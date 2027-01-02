// Tests de supabase/avis.sql à travers l'API, comme l'appli : Postgres local + PostgREST (lancés par tests/party/run.sh).
// Avis : proposer, relire, publier, modifier, retirer, signaler, masquer ; noms ; comptes supprimés par leur auteur ou par un admin.
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:54330';
const SECRET = process.env.JWT_SECRET || 'zeste-test-secret-zeste-test-secret-0123456789';
const PSQL = (process.env.PSQL || 'psql -h /tmp/pg -p 54329 -U postgres -d zt').split(' ');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ÉCHEC :', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)})`);
const sql = q => execFileSync(PSQL[0], [...PSQL.slice(1), '-Atq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
const jwt = (sub, more) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: now() + 3600, ...more }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
async function api(path, { as, method = 'GET', body, prefer } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (as) headers.Authorization = 'Bearer ' + as;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${API}/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (e) { }
  return { status: res.status, json, text };
}
const rpc = (f, body, as) => api('rpc/' + f, { method: 'POST', body: body || {}, as });
const err = r => (r.json && (r.json.message || r.json.hint)) || r.text;
const no = (r, re, m) => ok(r.status >= 400 && re.test(err(r)), `${m} (${r.status} ${err(r)})`);

sql(`delete from auth.users where email like '%@avis'`); sql(`delete from public.reviews`); sql(`delete from public.review_requests`);
sql(`insert into public.recipes (id, name) values ('avis-negroni', 'Negroni'), ('avis-daiquiri', 'Daiquiri') on conflict do nothing; insert into public.recipes (id, name, retired) values ('avis-retiree', 'Retirée', true) on conflict do nothing`);
const user = (n, name) => { const id = sql(`insert into auth.users (email) values ('${n}@avis') returning id`).split('\n')[0]; if (name) sql(`update public.profiles set public_name = '${name}' where id = '${id}'`); return { id, t: jwt(id) }; };
const A = user('camille', 'Camille'), B = user('hugo', 'Hugo'), C = user('ines', 'Inès'), D = user('sans-nom'), M = user('modo', 'Max'), ADM = user('admin');
sql(`insert into public.moderators (user_id) values ('${M.id}')`); sql(`insert into public.admins (user_id) values ('${ADM.id}')`);
const N = 'avis-negroni', T1 = 'Très amer, comme il faut. Parfait avec un zeste d\'orange.';
const put = (u, body, stars = 4.5, recipe = N, consent = true) => rpc('review_submit', { p_recipe: recipe, p_body: body, p_stars: stars, p_consent: consent }, u && u.t);
const pub = (q = '') => api(`reviews?select=id,author_name,recipe_id,stars,body&recipe_id=eq.${N}&order=published_at.desc${q}`);
const decide = (id, d, more, as = M) => rpc('review_decide', { p_id: id, p_decision: d, ...more }, as.t);

console.log('1. Proposer : conditions');
const anon = await put(null, T1); ok([401, 403].includes(anon.status), `sans compte : refusé (${anon.status})`);
no(await put(D, T1), /nom affiché requis/, 'sans nom affiché : refusé');
no(await put(A, T1, 4.5, N, false), /accord requis/, 'sans accord : refusé');
for (const s of [0, 5.5, 3.3, null]) no(await put(A, T1, s), /étoiles requises/, `${s} étoiles : refusé`);
no(await put(A, 'Trop bon'), /10 à 600/, '8 caractères : refusé');
no(await put(A, '  \n  Trop bon \n '), /10 à 600/, 'les espaces au bord ne comptent pas');
no(await put(A, 'x'.repeat(601)), /10 à 600/, '601 caractères : refusé');
for (const l of ['Voir https://exemple.org/recette', 'Ma version sur www.exemple.org', 'Le bar moncocktail.fr le sert bien', 'Écrire à moi@exemple.org pour en parler']) no(await put(A, l), /lien refusé/, `lien refusé : « ${l} »`);
no(await put(A, T1, 4, 'avis-retiree'), /recette introuvable/, 'recette retirée du catalogue : refusé');
no(await put(A, T1, 4, 'n-existe-pas'), /recette introuvable/, 'recette inconnue : refusé');
const q1 = (await put(A, T1)).json; ok(q1 > 0, 'avis proposé');
eq((await pub()).json, [], 'en attente : invisible pour tous');
const q1b = (await put(A, 'Amer.\n\n\n\nOn aime ou pas.\u202e Zeste d\'orange obligatoire.')).json;
eq(sql(`select count(*) from public.review_requests where author = '${A.id}'`), '1', 'une nouvelle version remplace celle en attente');
eq(sql(`select body from public.review_requests where id = ${q1b}`), 'Amer.\n\nOn aime ou pas. Zeste d\'orange obligatoire.', 'texte nettoyé (lignes vides, caractères invisibles)');

console.log('2. Droits : rien ne se lit ni ne s\'écrit en direct');
for (const t of ['review_requests', 'review_reports', 'account_removals']) for (const u of [null, A, M, ADM]) ok((await api(`${t}?select=*`, { as: u && u.t })).status >= 400, `${t} illisible`);
ok((await api('reviews?select=author')).status >= 400 && (await api('reviews?select=author', { as: A.t })).status >= 400, 'le compte derrière un avis ne se lit pas');
for (const [m, b] of [['POST', { author: A.id, author_name: 'X', recipe_id: N, stars: 5, body: 'x'.repeat(20), consent_at: new Date() }], ['PATCH', { stars: 5 }], ['DELETE']])
  ok((await api(`reviews${m === 'POST' ? '' : '?id=gt.0'}`, { as: M.t, method: m, body: b })).status >= 400, `reviews : ${m} direct refusé, même pour la modération`);
for (const [f, b] of [['reviews_mod'], ['review_decide', { p_id: q1b, p_decision: 'accept' }], ['review_moderate', { p_review: 1, p_action: 'hide' }]]) no(await rpc(f, b, A.t), /réservé à la modération/, `${f} : refusé à un compte ordinaire`);
for (const f of ['reviews_mod', 'reviews_mine', 'review_withdraw', 'reviews_gc', 'removal_open']) ok((await rpc(f, f === 'removal_open' ? { p_folder: 'x' } : {})).status >= 400, `${f} : refusé sans compte`);
ok((await rpc('reviews_gc', {}, ADM.t)).status >= 400, 'le ménage ne se lance pas par l\'API');

console.log('3. Relire, publier, refuser');
let mod = (await rpc('reviews_mod', {}, M.t)).json;
eq(mod.queue.map(x => [x.id, x.author_name, x.stars, x.live]), [[q1b, 'Camille', 4.5, null]], 'la file montre l\'avis, son auteur et ses étoiles');
no(await decide(q1b, 'refuse'), /motif requis/, 'refuser demande un motif');
eq((await decide(q1b, 'accept')).json, 'accepted', 'publié');
no(await decide(q1b, 'accept'), /introuvable/, 'une décision ne se prend qu\'une fois');
let list = (await pub()).json; eq(list.map(x => [x.author_name, x.stars]), [['Camille', 4.5]], 'lisible sans compte, avec le nom et les étoiles');
const ID = list[0].id;
eq((await api(`review_counts?select=recipe_id,n`)).json, [{ recipe_id: N, n: 1 }], 'nombre d\'avis par recette');
const q2 = (await put(B, 'Mélange raté, trop de glace dedans.', 2)).json;
await decide(q2, 'refuse', { p_code: 'autre', p_answer: 'Préciser ce qui ne va pas.' });
let mine = (await rpc('reviews_mine', {}, B.t)).json;
eq([mine.live, mine.asks.map(x => [x.state, x.code, x.answer])], [[], [['refused', 'autre', 'Préciser ce qui ne va pas.']]], 'refusé : l\'auteur lit le motif');
eq((await rpc('reviews_mine', {}, A.t)).json.live.length, 1, 'chacun ne voit que ses avis');
const q3 = (await put(A, 'Toujours aussi bon, mais avec un gros glaçon.', 5)).json;
eq((await pub()).json[0].stars, 4.5, 'modification en attente : la version publiée reste');
eq((await rpc('reviews_mod', {}, M.t)).json.queue[0].live.stars, 4.5, 'la modération voit aussi la version publiée');
await decide(q3, 'accept'); list = (await pub()).json;
eq([list.length, list[0].stars, list[0].id === ID], [1, 5, true], 'modification validée : un seul avis par compte et par recette');
ok(sql(`select edited_at is not null from public.reviews where id = ${ID}`) === 't', 'date de modification gardée');

console.log('4. Sa propre recette, une création retirée');
sql(`insert into public.community_recipes (id, author, author_name, data) values ('cm-avis000001', '${A.id}', 'Camille', '{"name":"Fizz","photo":"https://x/storage/v1/object/public/photos/communaute/cm-avis000001.jpg"}')`);
no(await put(A, T1, 5, 'cm-avis000001'), /sa propre recette/, 'pas d\'avis sur sa propre création');
await decide((await put(B, 'Léger et frais, parfait en été.', 4, 'cm-avis000001')).json, 'accept');
eq(sql(`select count(*) from public.reviews where recipe_id = 'cm-avis000001'`), '1', 'avis d\'un autre membre accepté');
sql(`delete from public.community_recipes where id = 'cm-avis000001'`);
eq(sql(`select count(*) from public.reviews where recipe_id = 'cm-avis000001'`), '0', 'création retirée : ses avis partent');

console.log('5. Signaler');
const rep = (u, id = ID, reason = 'faux', note = null) => rpc('review_report', { p_review: id, p_reason: reason, p_note: note }, u && u.t);
ok((await rep(null)).status >= 400, 'sans compte : refusé');
no(await rep(A), /son propre avis/, 'pas son propre avis');
ok((await rep(B, ID, 'nimporte')).status >= 400, 'motif inconnu : refusé');
eq((await rep(B, ID, 'faux', 'Jamais goûté')).json, { hidden: false }, '1er signalement');
no(await rep(B), /déjà signalé/, 'une fois par compte');
await rep(C); eq((await pub()).json.length, 1, '2 signalements : toujours visible');
eq((await rep(D)).json, { hidden: true }, '3e signalement : masqué');
eq((await pub()).json, [], 'masqué : invisible pour tous');
eq((await api('review_counts?select=recipe_id,n')).json, [], 'masqué : plus compté');
ok((await rpc('reviews_mine', {}, A.t)).json.live[0].hidden === true, 'l\'auteur sait qu\'il est masqué');
mod = (await rpc('reviews_mod', {}, M.t)).json;
eq([mod.flagged.length, mod.flagged[0].reports.length, mod.flagged[0].reports.some(x => x.note === 'Jamais goûté')], [1, 3, true], 'la modération voit les 3 signalements');
ok(!JSON.stringify(mod).includes(B.id), 'sans dire qui a signalé');
await rpc('review_moderate', { p_review: ID, p_action: 'show' }, M.t);
eq([(await pub()).json.length, (await rpc('reviews_mod', {}, M.t)).json.flagged.length], [1, 0], 'remis : visible, signalements classés');
await rpc('review_moderate', { p_review: ID, p_action: 'hide' }, M.t);
await decide((await put(A, 'Texte repris après remarque, toujours très bon.', 4)).json, 'accept');
eq((await pub()).json.length, 1, 'masqué puis corrigé et relu : de nouveau visible');
no(await rpc('review_moderate', { p_review: ID, p_action: 'remove' }, M.t), /motif requis/, 'retirer demande un motif');
await rpc('review_moderate', { p_review: ID, p_action: 'remove', p_code: 'perso', p_answer: 'Cite une personne.' }, M.t);
mine = (await rpc('reviews_mine', {}, A.t)).json;
eq([mine.live.length, mine.asks[0].state, mine.asks[0].code, mine.asks[0].answer], [0, 'removed', 'perso', 'Cite une personne.'], 'retiré : l\'auteur lit le motif');

console.log('6. Nom affiché, retrait par l\'auteur');
for (const u of [A, B, C]) await decide((await put(u, 'Un avis tout à fait ordinaire.', 4)).json, 'accept');
await put(A, 'Un autre avis, pas encore relu.', 3, 'avis-daiquiri');
await api(`profiles?id=eq.${A.id}`, { as: A.t, method: 'PATCH', body: { public_name: 'Camille R.' }, prefer: 'return=minimal' });
const names = async () => (await pub()).json.map(x => x.author_name).sort();
eq(await names(), ['Camille R.', 'Hugo', 'Inès'], 'le nom suit le profil');
await rpc('community_reset_name', { p_user: A.id }, M.t);
eq(await names(), ['Hugo', 'Inès', 'Membre'], 'nom remis à zéro : « Membre »');
eq((await rpc('review_withdraw', { p_recipe: N }, B.t)).json, 1, 'retirer son avis');
eq(await names(), ['Inès', 'Membre'], 'retiré tout de suite');
eq((await rpc('review_withdraw', { p_recipe: N }, B.t)).json, 0, 'rien de plus à retirer');
eq((await rpc('review_withdraw', {}, A.t)).json, 1, 'retirer tous ses avis');
eq(sql(`select count(*) from public.review_requests where author = '${A.id}' and state in ('pending', 'accepted')`), '0', 'demandes en attente comprises');

console.log('7. Compte supprimé par son auteur : avis gardé, sans nom');
const q7 = await rpc('delete_my_account', {}, jwt(C.id, { amr: [{ method: 'otp', timestamp: now() }] }));
eq(q7.json, { st: 'ok' }, 'compte supprimé');
eq(await names(), ['Ancien membre'], 'avis signé « Ancien membre »');
eq(sql(`select count(*) from public.reviews where author is null`), '1', 'plus aucun lien avec le compte');

console.log('8. Compte supprimé par un admin : avis effacés');
sql(`update public.profiles set public_name = 'Hugo' where id = '${B.id}'`);
for (let k = 0; k < 2; k++) await decide((await put(B, 'Un avis de trop, à effacer.', 1, k ? N : 'avis-daiquiri')).json, 'accept');
sql(`insert into public.community_recipes (id, author, author_name, data) values ('cm-avis000002', '${B.id}', 'Hugo', '{"name":"Mule","photo":"https://x/storage/v1/object/public/photos/communaute/cm-avis000002.jpg"}')`);
sql(`insert into storage.objects (bucket_id, name) values ('user-photos', '${B.id}/a.jpg'), ('user-photos', '${A.id}/b.jpg')`);
const kill = (u, why, as, more) => rpc('admin_delete_account', { p_user: u, p_reason: why, ...more }, as && as.t);
const WHY = 'Insultes répétées dans les avis, <b>malgré</b> un rappel.';
ok((await kill(B.id, WHY, null)).status >= 400, 'sans compte : refusé');
no(await kill(B.id, WHY, A), /réservé aux admins/, 'compte ordinaire : refusé');
no(await kill(B.id, WHY, M), /réservé aux admins/, 'modérateur : refusé');
no(await kill(ADM.id, WHY, ADM), /compte admin/, 'un admin ne se supprime pas ainsi');
no(await kill(B.id, 'Trop', ADM), /motif requis/, 'motif trop court : refusé');
no(await kill('00000000-0000-0000-0000-000000000000', WHY, ADM), /compte introuvable/, 'compte inconnu');
const see = (who, w) => sql(`begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${who}","role":"authenticated"}', true); select count(*) from storage.objects where name = '${w}'; commit;`).split('\n').pop();
eq(see(ADM.id, `${B.id}/a.jpg`), '0', 'avant la demande, un admin n\'a pas accès au dossier de photos');
eq((await kill(B.id, WHY, ADM)).json, { st: 'photos', names: [`${B.id}/a.jpg`] }, 'photos à effacer d\'abord');
eq(sql(`select count(*) from public.reviews where author = '${B.id}'`), '2', 'rien d\'autre n\'est encore effacé');
eq([see(ADM.id, `${B.id}/a.jpg`), see(ADM.id, `${A.id}/b.jpg`), see(M.id, `${B.id}/a.jpg`)], ['1', '0', '0'], 'le dossier s\'ouvre pour ce compte seulement, et pour l\'admin seulement');
sql(`delete from storage.objects where name = '${B.id}/a.jpg'`);
const mailOk = sql(`select to_regproc('net.http_post') is not null`) === 't';
if (mailOk) sql(`insert into vault.decrypted_secrets values ('zeste_brevo', 'xkeysib-test') on conflict (name) do update set decrypted_secret = excluded.decrypted_secret; truncate net.calls`);
const done = (await kill(B.id, WHY, ADM)).json;
eq(done, { st: 'ok', mail: mailOk, photos: [] }, 'compte supprimé');
eq(sql(`select count(*) from auth.users where id = '${B.id}'`), '0', 'le compte n\'existe plus');
eq(await names(), ['Ancien membre'], 'ses avis sont effacés, ceux des autres restent');
eq(sql(`select author_name is null and author is null from public.community_recipes where id = 'cm-avis000002'`), 't', 'recette publiée gardée, sans nom');
if (mailOk) {
  const m = JSON.parse(sql(`select body from net.calls order by id desc limit 1`));
  ok(m.to[0].email === 'hugo@avis' && m.textContent.includes(WHY) && /contester/.test(m.textContent) && !m.htmlContent, 'e-mail envoyé avec le motif et le moyen de contester');
  ok(!/\b(tu|ton|ta|tes|toi|vous|votre|vos)\b/i.test(m.textContent), 'e-mail impersonnel');
  sql(`delete from vault.decrypted_secrets where name = 'zeste_brevo'`);
}
const E = user('eve', 'Eve');
sql(`insert into public.community_recipes (id, author, author_name, data) values ('cm-avis000003', '${E.id}', 'Eve', '{"name":"Sour","photo":"https://x/storage/v1/object/public/photos/communaute/cm-avis000003.jpg"}')`);
eq((await kill(E.id, WHY, ADM, { p_recipes: true })).json, { st: 'ok', mail: false, photos: ['https://x/storage/v1/object/public/photos/communaute/cm-avis000003.jpg'] }, 'avec ses recettes : photos publiques rendues, et sans clé Brevo la réponse dit que rien n\'est parti');
eq(sql(`select count(*) from public.community_recipes where id = 'cm-avis000003'`), '0', 'recette retirée');

console.log('9. Limites et ménage');
for (let k = 0; k < 11; k++) sql(`insert into public.recipes (id, name) values ('avis-n${k}', 'N') on conflict do nothing`);
sql(`update public.profiles set public_name = 'Camille' where id = '${A.id}'`);
sql(`delete from public.review_requests where author = '${A.id}'`);
for (let k = 0; k < 10; k++) await put(A, T1, 4, 'avis-n' + k);
no(await put(A, T1, 4, 'avis-n10'), /en attente/, '11e avis en attente : refusé');
ok((await put(A, T1 + ' Encore.', 4, 'avis-n3')).status === 200, '… mais corriger un avis en attente reste possible');
sql(`update public.review_requests set state = 'refused', decided_at = now() - interval '13 months' where author = '${A.id}' and recipe_id = 'avis-n1'; update public.account_removals set done_at = now() - interval '13 months' where user_id = '${B.id}'`);
sql(`select public.reviews_gc()`);
eq(sql(`select count(*) from public.review_requests where author = '${A.id}'`), '9', 'demande traitée de plus d\'un an effacée');
eq(sql(`select count(*) from public.account_removals where user_id = '${B.id}'`), '0', 'trace d\'un compte supprimé effacée au bout d\'un an');

sql(`delete from auth.users where email like '%@avis'`); sql(`delete from public.reviews where recipe_id like 'avis-%'`);
sql(`delete from public.community_recipes where id like 'cm-avis%'`); sql(`delete from public.recipes where id like 'avis-%'`); sql(`delete from storage.objects where name like '%/b.jpg'`);
console.log(`\nAvis publics (base) : ${pass} OK, ${fail} échec(s)`);
process.exit(fail ? 1 : 0);
