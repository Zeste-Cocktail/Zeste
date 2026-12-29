-- Zeste 0.74 : textes du catalogue réécrits (style impersonnel, tournures plus simples) et degré de la Chartreuse jaune.
-- À lancer dans Supabase › SQL Editor, avant ou après la mise en ligne de la version 0.74.
-- Seuls les passages listés changent : le reste de chaque fiche n'est pas touché.
-- Peut être relancé sans risque : un passage déjà remplacé, ou réécrit entre-temps, est laissé tel quel.
-- Le tableau affiché à la fin donne l'état de chaque passage.

begin;

create temporary table textes (tbl text, id text, avant text, apres text) on commit drop;
insert into textes values
  ('collections', 'debutants',
    'Le secret le plus simple : remplir le verre de glaçons jusqu’en haut.',
    'Remplir le verre de glaçons jusqu’en haut.'),
  ('collections', 'debutants',
    'Un shaker ouvre la porte aux « sours » : un alcool, du citron et du sucre.',
    'Il permet de faire des « sours » (un alcool, du citron et du sucre).'),
  ('collections', 'debutants',
    'L’étape suivante : le shaker',
    'Avec un shaker'),
  ('collections', 'sans-alcool-classiques',
    'Un verre sans alcool mérite le même soin : glaçons en quantité, agrumes pressés au dernier moment et verre refroidi.',
    'Comme pour un cocktail alcoolisé : beaucoup de glaçons, des agrumes pressés au dernier moment et un verre refroidi.'),
  ('collections', 'sans-alcool-monde',
    'les boissons fraîches des cinq continents',
    'des boissons fraîches ou chaudes d’Amérique, d’Asie et d’Europe'),
  ('collections', 'modernes',
    'Les créations de bars des trente dernières années, devenues des incontournables.',
    'Des créations de bars depuis les années 1980, de New York à Londres.'),
  ('collections', 'hiver',
    'Boissons chaudes et réconfortantes, avec et sans alcool.',
    'Des boissons chaudes, avec et sans alcool.'),
  ('collections', 'sours',
    'Un alcool, du citron, du sucre : la structure la plus copiée du bar.',
    'Un alcool, du citron et du sucre, du Whiskey Sour à la Margarita.'),
  ('collections', 'bulles',
    'Champagne, prosecco et crémant pour les grandes occasions.',
    'Des cocktails au champagne, au prosecco ou au crémant.'),
  ('collections', 'cocktails-zeste',
    'Les créations originales de Zeste, imaginées et testées pour l’appli.',
    'Les recettes créées pour Zeste.'),
  ('collections', 'anisee',
    'Le pastis autrement',
    'Le pastis en cocktail'),
  ('collections', 'anisee',
    'Le pastis ne se limite pas au verre d’eau fraîche. Son anis et sa réglisse s’accordent',
    'L’anis et la réglisse du pastis s’accordent'),
  ('collections', 'anisee',
    'Le pastis se marie très bien avec le froid : servir bien glacé, avec beaucoup de glaçons, et ne pas hésiter à ajouter quelques traits de bitter.',
    'Servir bien glacé, avec beaucoup de glaçons, et ajouter quelques traits de bitter selon le goût.'),
  ('collections', 'anisee',
    'n’hésitez pas à comparer plusieurs marques',
    'comparer plusieurs marques aide à choisir'),
  ('recipes', 'blue-lagoon',
    'Vous pouvez utiliser ou non de la limonade gazeuse à votre convenance.',
    'La limonade peut être gazeuse ou non.'),
  ('recipes', 'blue-lagoon',
    'Pour plus de profondeur et toujours une belle couleur, vous pouvez ajouter quelques traits de liqueur de fruits rouges.',
    'Quelques traits de liqueur de fruits rouges donnent plus de profondeur et gardent une belle couleur.'),
  ('recipes', 'eggnog',
    'Les spiritueux de base de ce cocktail varient',
    'Les spiritueux de base varient'),
  ('recipes', 'eggnog',
    'n’hésitez pas à essayer d’autres associations, en mélange comme seuls !',
    'essayer d’autres associations, en mélange ou seuls.'),
  ('recipes', 'bandung',
    'à votre convenance',
    'selon le goût'),
  ('recipes', 'concombre-menthe',
    'n’hésitez pas à essayer avec ce que vous avez (mais ne mixez jamais les feuilles, pour',
    'essayer avec ce qu’il y a dans la cuisine (sans jamais mixer les feuilles, pour'),
  ('recipes', 'concombre-menthe',
    'Vous pouvez aussi mixer',
    'Il est aussi possible de mixer'),
  ('recipes', 'tropical-cinnamon-fizz',
    'de votre ginger beer',
    'de la ginger beer'),
  ('recipes', 'tropical-cinnamon-fizz',
    'Si le résultat vous semble',
    'Si le résultat semble'),
  ('recipes', 'tropical-cinnamon-fizz',
    'afin que le speculoos ai le temps',
    'afin que le spéculoos ait le temps'),
  ('recipes', 'brandy-crusta',
    'trouvez un citron faisant la bonne circonférence, puis découpez',
    'trouver un citron de la bonne circonférence, puis découper'),
  ('recipes', 'bijou',
    'Si vous trouvez cette boisson trop sucrée, vous pouvez exprimer',
    'Si elle est trop sucrée, exprimer'),
  ('recipes', 'chocolate-taza',
    'Si vous utilisez de la maïzena',
    'Avec de la maïzena'),
  ('recipes', 'calisson',
    'Si vous n’êtes pas amateur d’amaretto ou n’en avez pas, le',
    'Sans amaretto, le'),
  ('recipes', 'agua-pepino',
    'très variable ; testez avec',
    'très variable : essayer avec'),
  ('recipes', 'gin-rickey',
    'Libre à vous cependant de vous l''approprier en y ajoutant une liqueur de fruit ou bien directement des fruits écrasés en utilisant un shaker.',
    'Il se personnalise avec une liqueur de fruit, ou avec des fruits écrasés au shaker.'),
  ('recipes', 'big-juicy',
    'Pensez à varier la quantité des sirops selon que votre jus de cranberry soit sucré ou non. Ne pas hésiter à retirer du jus de citron vert si la recette vous paraît trop acidulée.',
    'Varier la quantité des sirops selon que le jus de cranberry est sucré ou non. Retirer du jus de citron vert si le résultat est trop acidulé.'),
  ('recipes', 'cold-brew-julep',
    'vous pouvez rajouter',
    'ajouter'),
  ('recipes', 'blue-hawaiian',
    'Vous pouvez en faire une version glacée en mixant tous',
    'Pour une version glacée, mixer tous'),
  ('preps', 'prep-sirop-miel',
    'Le miel seul est trop difficile à doser. De plus, il cristallise au contact du froid et se figerait donc dans votre shaker ou verre.',
    'Le miel seul est difficile à doser, et il se fige au contact du froid, dans le shaker ou le verre.'),
  ('preps', 'prep-sirop-rose',
    'Essayez de varier les variétés dans une même recette pour trouver le mélange qui vous convient le plus.',
    'Mélanger plusieurs variétés dans une même recette permet de trouver le goût voulu.'),
  ('preps', 'prep-sirop-curcuma',
    'réveille ses arômes',
    'le rend plus parfumé');

do $$
declare t record;
begin
  for t in select * from textes loop
    -- Un seul remplacement de texte dans la fiche, quel que soit le champ (note, étape, description, bloc).
    execute format('update public.%I set data = replace(data::text, $1, $2)::jsonb, updated_at = now()
      where id = $3 and strpos(data::text, $1) > 0', t.tbl) using t.avant, t.apres, t.id;
  end loop;
end $$;

-- Chartreuse jaune : 43 % vol. sur la bouteille (le catalogue disait 40).
update public.ingredients set abv = 43, updated_at = now() where id = 'chartreuse-jaune' and abv = 40;

select t.tbl, t.id, t.apres as texte,
  case when strpos(d.data, t.apres) > 0 then 'à jour' else 'à vérifier : texte différent dans la base' end as etat
from textes t left join (
  select 'recipes' as tbl, id, data::text as data from public.recipes
  union all select 'preps', id, data::text from public.preps
  union all select 'collections', id, data::text from public.collections
) d on d.tbl = t.tbl and d.id = t.id
order by etat desc, t.tbl, t.id;

commit;
