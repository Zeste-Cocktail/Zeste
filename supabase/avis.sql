-- Zeste 1.3 : avis publics sur les recettes (relus avant publication), et suppression d'un compte par un admin.
-- À lancer une fois dans Supabase › SQL Editor, après communaute.sql, tendances.sql et suppression-compte.sql. Peut être relancé sans risque.
--
-- Le parcours (décisions de Noé, doc « Notes et avis », 2 janvier 2027) :
--   1. Sur la fiche, « Mon avis » est réglé sur Privé, Amis (invités d'une party) ou Tous. « Tous » ouvre un récapitulatif, puis
--      review_submit() enregistre une demande : texte (10 à 600 caractères, sans lien), étoiles, accord daté. Rien ne part sans cette
--      étape : un ancien avis « Public » (party) n'est jamais repris.
--   2. Un modérateur (ou l'admin) publie ou refuse avec un motif : review_decide(). Un avis modifié repasse par la file ; la version
--      publiée reste en ligne en attendant.
--   3. Un avis par compte et par recette. L'auteur d'une création publiée n'en donne pas sur sa propre recette.
--   4. L'auteur retire son avis quand il veut, sans modération : review_withdraw().
--   5. « Signaler » (review_report) : au 3e signalement de comptes différents, l'avis est masqué en attendant la décision.
--      La modération masque, remet, classe ou retire (review_moderate) ; un retrait a un motif, montré à l'auteur.
--   6. Compte supprimé par son auteur (ou inactif depuis 2 ans) : ses avis restent, signés « Ancien membre » ; l'appli propose de les
--      effacer avant. Compte supprimé par un admin pour non-respect des règles : ses avis sont effacés (admin_delete_account).
-- Les signalements, les demandes traitées et la trace des comptes supprimés sont effacés au bout d'un an (pg_cron, reviews_gc).
--
-- Avertissements de l'Advisor voulus (0029, fonction security definer appelable avec un compte) : review_submit(), review_withdraw(),
-- review_report(), review_decide(), review_moderate(), reviews_mine(), reviews_mod(), admin_delete_account(), removal_open().
-- Elles vérifient elles-mêmes qui appelle ; aucune n'est appelable sans compte. Info 0008 voulue : review_requests, review_reports et
-- account_removals sans règle RLS (personne ne les lit par l'API, seules ces fonctions les consultent).

-- 1. Avis publiés : lisibles par tous, sauf masqués -----------------------------------------------------------------------------
create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  author uuid references auth.users on delete set null,  -- jamais lisible par l'API (droits par colonne plus bas)
  author_name text not null,             -- copie du nom affiché ; « Membre » s'il est remis à zéro, « Ancien membre » sans compte
  recipe_id text not null check (recipe_id ~ '^[a-z0-9-]{1,80}$'),
  stars numeric(2, 1) not null check (stars between 0.5 and 5 and stars * 2 = trunc(stars * 2)),
  body text not null check (char_length(body) between 10 and 600),
  hidden boolean not null default false, -- masqué (3 signalements, ou par la modération)
  consent_at timestamptz not null,
  published_at timestamptz not null default now(),
  edited_at timestamptz,                 -- dernière modification validée
  unique (author, recipe_id)
);
create index if not exists reviews_recipe_idx on public.reviews (recipe_id, published_at desc);
alter table public.reviews enable row level security;
drop policy if exists "avis : lecture publique" on public.reviews;
create policy "avis : lecture publique" on public.reviews for select to anon, authenticated using (not hidden);
revoke all on public.reviews from public, anon, authenticated;
grant select (id, author_name, recipe_id, stars, body, hidden, published_at, edited_at) on public.reviews to anon, authenticated;

-- Nombre d'avis par recette : lu avec le catalogue. Une fiche ne demande des avis à la base que s'il y en a.
create or replace view public.review_counts with (security_invoker = true) as
  select recipe_id, count(*)::int as n from public.reviews where not hidden group by recipe_id;
revoke all on public.review_counts from public, anon, authenticated;
grant select on public.review_counts to anon, authenticated;

-- 2. Demandes et signalements : jamais lus directement ---------------------------------------------------------------------------
create table if not exists public.review_requests (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade,
  recipe_id text not null check (recipe_id ~ '^[a-z0-9-]{1,80}$'),
  stars numeric(2, 1) not null,
  body text not null,
  state text not null default 'pending' check (state in ('pending', 'accepted', 'refused', 'removed')), -- removed : avis publié, puis retiré par la modération
  code text check (code in ('choquant', 'horssujet', 'faux', 'perso', 'alcool', 'autre')),
  answer text check (char_length(answer) <= 1000),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users on delete set null
);
create unique index if not exists review_requests_pending_idx on public.review_requests (author, recipe_id) where state = 'pending';
create index if not exists review_requests_author_idx on public.review_requests (author, created_at);
create index if not exists review_requests_queue_idx on public.review_requests (created_at) where state = 'pending';
create index if not exists review_requests_decided_by_idx on public.review_requests (decided_by);
alter table public.review_requests enable row level security;
revoke all on public.review_requests from public, anon, authenticated;

create table if not exists public.review_reports (
  id bigint generated always as identity primary key,
  review_id bigint not null references public.reviews on delete cascade,
  reporter uuid references auth.users on delete set null,
  reason text not null check (reason in ('choquant', 'horssujet', 'faux', 'perso', 'alcool', 'autre')),
  note text check (char_length(note) <= 500),
  state text not null default 'open' check (state in ('open', 'closed')),
  created_at timestamptz not null default now(),
  unique (review_id, reporter)
);
create index if not exists review_reports_reporter_idx on public.review_reports (reporter, created_at);
alter table public.review_reports enable row level security;
revoke all on public.review_reports from public, anon, authenticated;

-- 3. Nom affiché, comptes supprimés, recettes retirées -----------------------------------------------------------------------------
create or replace function public.reviews_name_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.public_name is distinct from old.public_name then
    update public.reviews set author_name = coalesce(new.public_name, 'Membre') where author = new.id;
  end if;
  return new;
end $$;
revoke all on function public.reviews_name_sync() from public, anon, authenticated;
drop trigger if exists reviews_name_sync on public.profiles;
create trigger reviews_name_sync after update of public_name on public.profiles for each row execute function public.reviews_name_sync();

create or replace function public.reviews_orphan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.author is null then new.author_name := 'Ancien membre'; end if;
  return new;
end $$;
revoke all on function public.reviews_orphan() from public, anon, authenticated;
drop trigger if exists reviews_orphan on public.reviews;
create trigger reviews_orphan before update of author on public.reviews for each row execute function public.reviews_orphan();

-- Une création retirée du catalogue de tous emporte ses avis.
create or replace function public.reviews_recipe_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reviews where recipe_id = old.id;
  delete from public.review_requests where recipe_id = old.id;
  return old;
end $$;
revoke all on function public.reviews_recipe_gone() from public, anon, authenticated;
drop trigger if exists reviews_recipe_gone on public.community_recipes;
create trigger reviews_recipe_gone after delete on public.community_recipes for each row execute function public.reviews_recipe_gone();

-- 4. Écrire, retirer, signaler -------------------------------------------------------------------------------------------------------
-- Texte nettoyé : ni caractère de contrôle ni changement de sens d'écriture, une ligne vide au plus entre deux paragraphes.
create or replace function public.review_clean(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\u0001-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', 'g'),
    '\s*\n\s*\n\s*', E'\n\n', 'g'), E' \n\t')
$$;
-- Ni adresse de site, ni e-mail.
create or replace function public.review_has_link(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p ~* '(https?:|www\.|[a-z0-9-]+\.(com|fr|net|org|io|co|ch|app|shop|xyz|info|biz|tv|ly|gg)\M|\S+@\S+\.\S+)'
$$;
revoke all on function public.review_clean(text) from public, anon, authenticated;
revoke all on function public.review_has_link(text) from public, anon, authenticated;

-- Proposer ou modifier son avis. Une nouvelle demande remplace celle en attente. 10 demandes en attente et 30 par jour au plus.
create or replace function public.review_submit(p_recipe text, p_body text, p_stars numeric, p_consent boolean) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); b text := public.review_clean(p_body); req bigint;
begin
  if uid is null then raise exception 'non connecté'; end if;
  if p_consent is not true then raise exception 'accord requis'; end if;
  if (select public_name from public.profiles where id = uid) is null then raise exception 'nom affiché requis'; end if;
  if p_stars is null or p_stars not between 0.5 and 5 or p_stars * 2 <> trunc(p_stars * 2) then raise exception 'étoiles requises'; end if;
  if char_length(b) not between 10 and 600 then raise exception 'avis de 10 à 600 caractères'; end if;
  if public.review_has_link(b) then raise exception 'lien refusé'; end if;
  if exists (select 1 from public.community_recipes where id = p_recipe and author = uid) then raise exception 'sa propre recette'; end if;
  if not exists (select 1 from public.recipes where id = p_recipe and not coalesce(retired, false))
    and not exists (select 1 from public.community_recipes where id = p_recipe and not hidden) then raise exception 'recette introuvable'; end if;
  if (select count(*) from public.review_requests where author = uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'trop d''avis aujourd''hui';
  end if;
  delete from public.review_requests where author = uid and recipe_id = p_recipe and state = 'pending';
  if (select count(*) from public.review_requests where author = uid and state = 'pending') >= 10 then raise exception 'trop d''avis en attente'; end if;
  insert into public.review_requests (author, recipe_id, stars, body) values (uid, p_recipe, p_stars, b) returning id into req;
  return req;
end $$;

-- Retirer son avis, publié ou en attente. Sans recette : tous ses avis (avant de supprimer le compte). Renvoie le nombre d'avis publiés effacés.
create or replace function public.review_withdraw(p_recipe text default null) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'non connecté'; end if;
  delete from public.review_requests where author = uid and (p_recipe is null or recipe_id = p_recipe) and state in ('pending', 'accepted');
  delete from public.reviews where author = uid and (p_recipe is null or recipe_id = p_recipe);
  get diagnostics n = row_count;
  return n;
end $$;

-- Signaler un avis (avec un compte) : une fois par compte et par avis, 20 par jour au plus. Au 3e signalement ouvert, l'avis est masqué.
create or replace function public.review_report(p_review bigint, p_reason text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; who uuid;
begin
  if uid is null then raise exception 'non connecté'; end if;
  select author into who from public.reviews where id = p_review and not hidden;
  if not found then raise exception 'avis introuvable'; end if;
  if who = uid then raise exception 'son propre avis'; end if;
  if (select count(*) from public.review_reports where reporter = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'trop de signalements aujourd''hui';
  end if;
  insert into public.review_reports (review_id, reporter, reason, note) values (p_review, uid, p_reason, nullif(btrim(coalesce(p_note, '')), ''))
    on conflict (review_id, reporter) do nothing;
  if not found then raise exception 'avis déjà signalé'; end if;
  select count(distinct reporter) into n from public.review_reports where review_id = p_review and state = 'open';
  if n >= 3 then update public.reviews set hidden = true where id = p_review; end if;
  return jsonb_build_object('hidden', n >= 3);
end $$;

-- Ses avis : publiés (live) et demandes (asks, de la plus récente à la plus ancienne).
create or replace function public.reviews_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'live', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'recipe_id', recipe_id, 'stars', stars, 'body', body, 'hidden', hidden, 'published_at', published_at, 'edited_at', edited_at) order by published_at desc)
      from public.reviews where author = (select auth.uid())), '[]'),
    'asks', coalesce((select jsonb_agg(to_jsonb(q) order by q.id desc) from (
      select id, recipe_id, stars, body, state, code, answer, created_at, decided_at from public.review_requests
      where author = (select auth.uid()) order by id desc limit 200) q), '[]'))
$$;

-- 5. Modération ----------------------------------------------------------------------------------------------------------------------
-- File : avis à relire (avec la version publiée, s'il y en a une), avis signalés ou masqués avec leurs signalements ouverts.
create or replace function public.reviews_mod() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'réservé à la modération'; end if;
  return jsonb_build_object(
    'queue', coalesce((select jsonb_agg(to_jsonb(q) order by q.id) from (
      select r.id, r.author, p.public_name as author_name, r.recipe_id, r.stars, r.body, r.created_at,
        (select jsonb_build_object('stars', v.stars, 'body', v.body) from public.reviews v where v.author = r.author and v.recipe_id = r.recipe_id) as live
      from public.review_requests r left join public.profiles p on p.id = r.author where r.state = 'pending' order by r.id limit 100) q), '[]'),
    'flagged', coalesce((select jsonb_agg(to_jsonb(q) order by q.id desc) from (
      select v.id, v.author, v.author_name, v.recipe_id, v.stars, v.body, v.hidden, v.published_at,
        coalesce((select jsonb_agg(jsonb_build_object('reason', s.reason, 'note', s.note, 'created_at', s.created_at) order by s.id desc)
          from public.review_reports s where s.review_id = v.id and s.state = 'open'), '[]') as reports
      from public.reviews v
      where v.hidden or exists (select 1 from public.review_reports s where s.review_id = v.id and s.state = 'open')
      order by v.id desc limit 200) q), '[]'));
end $$;

-- Publier (accept) ou refuser (refuse, avec un motif) un avis en attente.
create or replace function public.review_decide(p_id bigint, p_decision text, p_code text default null, p_answer text default null) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare r public.review_requests; rid bigint;
begin
  if not public.is_moderator() then raise exception 'réservé à la modération'; end if;
  select * into r from public.review_requests where id = p_id and state = 'pending' for update;
  if not found then raise exception 'avis introuvable'; end if;
  if p_decision = 'accept' then
    insert into public.reviews as v (author, author_name, recipe_id, stars, body, consent_at)
      values (r.author, coalesce((select public_name from public.profiles where id = r.author), 'Membre'), r.recipe_id, r.stars, r.body, r.consent_at)
      on conflict (author, recipe_id) do update set author_name = excluded.author_name, stars = excluded.stars, body = excluded.body,
        consent_at = excluded.consent_at, hidden = false, edited_at = now()
      returning id into rid;
    -- Nouveau texte relu : les signalements visaient l'ancien.
    update public.review_reports set state = 'closed' where review_id = rid and state = 'open';
  elsif p_decision = 'refuse' then
    if p_code is null then raise exception 'motif requis'; end if;
  else raise exception 'décision inconnue';
  end if;
  update public.review_requests set state = case p_decision when 'accept' then 'accepted' else 'refused' end,
    code = case when p_decision = 'refuse' then p_code end, answer = nullif(btrim(coalesce(p_answer, '')), ''), decided_at = now(), decided_by = (select auth.uid())
    where id = p_id;
  return case p_decision when 'accept' then 'accepted' else 'refused' end;
end $$;

-- Sur un avis publié : hide (masquer), show (remettre et classer les signalements), close (classer), remove (retirer, avec un motif
-- que l'auteur lit dans l'appli).
create or replace function public.review_moderate(p_review bigint, p_action text, p_code text default null, p_answer text default null) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare v public.reviews;
begin
  if not public.is_moderator() then raise exception 'réservé à la modération'; end if;
  select * into v from public.reviews where id = p_review for update;
  if not found then raise exception 'avis introuvable'; end if;
  if p_action = 'hide' then update public.reviews set hidden = true where id = p_review;
  elsif p_action in ('show', 'close') then
    update public.review_reports set state = 'closed' where review_id = p_review and state = 'open';
    if p_action = 'show' then update public.reviews set hidden = false where id = p_review; end if;
  elsif p_action = 'remove' then
    if p_code is null then raise exception 'motif requis'; end if;
    if v.author is not null then
      insert into public.review_requests (author, recipe_id, stars, body, state, code, answer, consent_at, decided_at, decided_by)
        values (v.author, v.recipe_id, v.stars, v.body, 'removed', p_code, nullif(btrim(coalesce(p_answer, '')), ''), v.consent_at, now(), (select auth.uid()));
    end if;
    delete from public.reviews where id = p_review;
  else raise exception 'action inconnue';
  end if;
  return true;
end $$;

-- 6. Suppression d'un compte par un admin, pour non-respect des règles ----------------------------------------------------------------
-- Réservée aux admins (pas aux modérateurs) : elle est définitive. Même déroulé que delete_my_account() : tant qu'il reste des photos,
-- la fonction renvoie leurs noms (st : photos), l'appli de l'admin les efface par l'API Storage, puis rappelle.
-- Avis effacés ; recettes publiées gardées sans nom, ou retirées si p_recipes. La personne reçoit le motif par e-mail (clé zeste_brevo
-- du Vault, voir inactifs.sql) ; sans clé, le compte est supprimé quand même et la réponse le dit (mail : false).
create table if not exists public.account_removals (
  user_id uuid primary key,              -- compte visé ; l'identifiant ne mène plus à personne une fois le compte supprimé
  reason text not null check (char_length(reason) between 10 and 1000),
  asked_at timestamptz not null default now(),
  done_at timestamptz,
  by_admin uuid references auth.users on delete set null
);
create index if not exists account_removals_by_idx on public.account_removals (by_admin);
alter table public.account_removals enable row level security;
revoke all on public.account_removals from public, anon, authenticated;

-- Un admin n'accède au dossier de photos d'un compte que le temps de sa suppression (une heure).
create or replace function public.removal_open(p_folder text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() and exists (select 1 from public.account_removals where user_id::text = p_folder and done_at is null and asked_at > now() - interval '1 hour')
$$;
drop policy if exists "photos perso : lecture, compte à supprimer" on storage.objects;
create policy "photos perso : lecture, compte à supprimer" on storage.objects for select to authenticated
  using (bucket_id = 'user-photos' and public.removal_open((storage.foldername(name))[1]));
drop policy if exists "photos perso : suppression, compte à supprimer" on storage.objects;
create policy "photos perso : suppression, compte à supprimer" on storage.objects for delete to authenticated
  using (bucket_id = 'user-photos' and public.removal_open((storage.foldername(name))[1]));

create or replace function public.removal_mail(p_email text, p_reason text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'sender', jsonb_build_object('name', 'Zeste', 'email', 'noreply@zeste-cocktail.fr'),
    'to', jsonb_build_array(jsonb_build_object('email', p_email)),
    'replyTo', jsonb_build_object('email', 'contact@zeste-cocktail.fr'),
    'subject', 'Compte Zeste supprimé par la modération',
    'tags', jsonb_build_array('compte-supprime'),
    'textContent', 'Bonjour,' || E'\n\n'
      || 'Le compte Zeste lié à cette adresse a été supprimé, car il ne respectait pas les Conditions d''utilisation. Motif donné par la modération :' || E'\n\n'
      || p_reason || E'\n\n'
      || 'Ce qui était enregistré en ligne avec ce compte est effacé, avis publiés compris. Les données enregistrées sur un appareil ne sont pas touchées.' || E'\n\n'
      || 'Pour contester cette décision : contact@zeste-cocktail.fr. Un recours devant un tribunal reste possible.' || E'\n\n' || 'Zeste')
$$;
revoke all on function public.removal_mail(text, text) from public, anon, authenticated;

create or replace function public.admin_delete_account(p_user uuid, p_reason text, p_recipes boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare names jsonb; pics jsonb := '[]'; addr text; brevo text; sent boolean := false; why text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then raise exception 'réservé aux admins'; end if;
  if p_user = (select auth.uid()) or exists (select 1 from public.admins where user_id = p_user) then raise exception 'compte admin'; end if;
  if char_length(why) not between 10 and 1000 then raise exception 'motif requis'; end if;
  select email into addr from auth.users where id = p_user;
  if not found then raise exception 'compte introuvable'; end if;
  insert into public.account_removals (user_id, reason, by_admin) values (p_user, why, (select auth.uid()))
    on conflict (user_id) do update set reason = excluded.reason, by_admin = excluded.by_admin, asked_at = now(), done_at = null;
  select jsonb_agg(o.name) into names from (
    select name from storage.objects where bucket_id = 'user-photos' and (storage.foldername(name))[1] = p_user::text limit 1000) o;
  if names is not null then return jsonb_build_object('st', 'photos', 'names', names); end if;

  delete from public.reviews where author = p_user;
  if p_recipes then
    with gone as (delete from public.community_recipes where author = p_user returning data ->> 'photo' as photo)
    select coalesce(jsonb_agg(photo) filter (where coalesce(photo, '') <> ''), '[]') into pics from gone;
  end if;
  begin update storage.objects set owner = null where owner = p_user; exception when others then null; end;
  begin update storage.objects set owner_id = null where owner_id = p_user::text; exception when others then null; end;
  delete from auth.users where id = p_user;
  update public.account_removals set done_at = now() where user_id = p_user;
  -- L'e-mail part avec la transaction (pg_net) : pas d'envoi si la suppression échoue.
  begin
    if addr is not null and to_regproc('net.http_post') is not null and to_regclass('vault.decrypted_secrets') is not null then
      execute 'select decrypted_secret from vault.decrypted_secrets where name = ''zeste_brevo''' into brevo;
      if coalesce(brevo, '') <> '' then
        execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
          using 'https://api.brevo.com/v3/smtp/email', public.removal_mail(addr, why),
            jsonb_build_object('api-key', brevo, 'Content-Type', 'application/json', 'accept', 'application/json');
        sent := true;
      end if;
    end if;
  exception when others then sent := false; end;
  return jsonb_build_object('st', 'ok', 'mail', sent, 'photos', pics);
end $$;

-- 7. Droits et ménage -------------------------------------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['review_submit(text, text, numeric, boolean)', 'review_withdraw(text)', 'review_report(bigint, text, text)', 'reviews_mine()', 'reviews_mod()',
    'review_decide(bigint, text, text, text)', 'review_moderate(bigint, text, text, text)', 'removal_open(text)', 'admin_delete_account(uuid, text, boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

create or replace function public.reviews_gc() returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.review_reports where created_at < now() - interval '1 year';
  delete from public.review_requests where state <> 'pending' and coalesce(decided_at, created_at) < now() - interval '1 year';
  delete from public.account_removals where coalesce(done_at, asked_at) < now() - interval '1 year';
$$;
revoke all on function public.reviews_gc() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('zeste-avis-menage', '33 4 * * *', 'select public.reviews_gc()');
  else
    raise notice 'pg_cron n''est pas activé : le ménage des avis ne sera pas planifié.';
  end if;
end $$;
