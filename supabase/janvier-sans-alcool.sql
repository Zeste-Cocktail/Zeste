-- Zeste 1.1.0 : collection « Janvier sans alcool » (18 recettes déjà au catalogue), mise en avant sur l'accueil en janvier.
-- À coller dans Supabase › SQL Editor (projet Zeste), puis « Run », avant la mise en ligne de la 1.1.0.
-- Met aussi des bitters sans alcool dans le Cinderella, à la place de l'Angostura (44,7 % vol.) : il devient vraiment sans alcool.
-- Ne touche à aucune autre recette ni à une autre collection. Peut être relancé sans risque (remet la collection à cette version).
-- Même contenu que COLLECTIONS dans data.js. Position 6 : en tête du groupe « Sans alcool » (à égalité, l'appli trie par id).

insert into public.collections (id, position, data)
values ('janvier-sans-alcool', 6, $json${
  "group": "Sans alcool",
  "name": "Janvier sans alcool",
  "curator": "Sélection Zeste",
  "desc": "Dix-huit cocktails sans alcool pour le Dry January : des bulles, des épices, de l’amertume et trois boissons chaudes.",
  "blocks": [
    {
      "type": "text",
      "title": "Un mois de pause",
      "text": "Du 1er au 31 janvier, le Dry January, ou Défi de janvier, propose un mois sans alcool pour faire le point sur sa consommation. L’alcool augmente le risque de plusieurs cancers et d’hypertension ; boire moins réduit ce risque.\n\nCes recettes gardent ce qui fait un cocktail : un équilibre entre le sucre et l’acidité, de l’amertume, des épices, des bulles."
    },
    {
      "type": "recipes",
      "title": "Longs et pétillants",
      "cols": 3,
      "ids": [
        "ginger-no-jito",
        "concombre-menthe",
        "grenade-menthe",
        "pomme-cannelle-fizz",
        "pamplemousse-romarin",
        "lime-rickey"
      ]
    },
    {
      "type": "text",
      "title": "La liste de courses",
      "text": "Pour les recettes pétillantes : des citrons verts et jaunes, de la menthe, du romarin, un concombre, de l’eau gazeuse, de la ginger beer, des jus de pomme, de grenade et de pamplemousse, des sirops de sucre, de cannelle et de menthe."
    },
    {
      "type": "recipes",
      "title": "Fruités et acidulés",
      "cols": 3,
      "ids": [
        "brume-earl-grey",
        "pinch-hitter",
        "distinguished-guest",
        "dawn-patrol",
        "prohibition-daisy",
        "big-juicy"
      ]
    },
    {
      "type": "tip",
      "text": "La plupart des bitters contiennent de l’alcool, environ 45 % pour l’Angostura. Pour un verre vraiment sans alcool, choisir des bitters sans alcool."
    },
    {
      "type": "recipes",
      "title": "Au café, pour l’amertume",
      "cols": 3,
      "ids": [
        "espresso-tonic",
        "cold-brew-julep",
        "pineapple-espresso-tonic"
      ]
    },
    {
      "type": "recipes",
      "title": "Au chaud",
      "cols": 3,
      "ids": [
        "cidre-chaud",
        "the-gingembre-citron",
        "golden-milk"
      ]
    },
    {
      "type": "text",
      "title": "Avant un arrêt complet",
      "text": "En cas de consommation quotidienne ou importante, un arrêt brutal peut être dangereux : en parler d’abord à un médecin. Alcool Info Service répond au 0 980 980 930, de 8 h à 23 h, tous les jours (appel anonyme et non surtaxé)."
    }
  ]
}$json$::jsonb)
on conflict (id) do update set data = excluded.data, position = excluded.position, retired = false, updated_at = now();

-- Cinderella : « Bitters sans alcool » est déjà un ingrédient du catalogue. Même quantité, le reste de la recette ne change pas.
update public.recipes set
  data = data || jsonb_build_object(
    'ings', (select jsonb_agg(case when x->>'id' = 'angostura' then x || '{"id": "bitters-sans-alcool"}' else x end order by n)
             from jsonb_array_elements(data->'ings') with ordinality t(x, n)),
    'note', 'Avec des bitters classiques, comme l’Angostura, la boisson contient un peu d’alcool.'),
  updated_at = now()
where id = 'cinderella' and data->'ings' @> '[{"id": "angostura"}]';

-- Vérification : 18 recettes, 0 introuvable, bitters_ok = true.
select c.id, count(*) as recettes, count(*) filter (where r.id is null) as introuvables,
  (select data->'ings' @> '[{"id": "bitters-sans-alcool"}]' from public.recipes where id = 'cinderella') as bitters_ok
from public.collections c, jsonb_array_elements(c.data->'blocks') b, jsonb_array_elements_text(coalesce(b->'ids', '[]'::jsonb)) x(rid)
left join public.recipes r on r.id = x.rid and not r.retired
where c.id = 'janvier-sans-alcool' group by c.id;
