# Déploiement

Zeste est un site statique publié sur GitHub Pages par le workflow « Mise en ligne » (`.github/workflows/mise-en-ligne.yml`),
à chaque poussée sur `main` et chaque nuit (bouton « Run workflow » aussi). Réglage GitHub nécessaire : Settings › Pages › Build and deployment ›
Source : « GitHub Actions ». Le domaine `zeste-cocktail.fr` est gardé dans ces réglages (le fichier `CNAME` est aussi publié).

Le dépôt garde les sources lisibles : la minification se fait au moment du déploiement, jamais dans les fichiers du dépôt,
et le développement ne demande aucune étape de construction.

## Copie minifiée

`scripts/construire-site.sh` construit le site publié dans `_site/` (ignoré par git) :

- copie du dépôt sans ce qui ne sert qu'au développement (`tests/`, `scripts/`, `supabase/`, `docs/`, `README.md`, `LICENSE`) ;
- tous les `*.js` de la racine et `app.css` minifiés par esbuild (version figée dans le script), sans carte source,
  avec une mention de droits en tête. Les noms de premier niveau, partagés entre fichiers, ne sont pas renommés ;
- polices (`fonts/`, `OFL.txt` compris), icônes et photos copiées telles quelles ;
- garde-fous : échec si `APP_VERSION`, `VERSION` de `sw.js`, `CNAME`, `fonts/OFL.txt` ou un fichier listé dans `sw.js` manque,
  ou si une carte source apparaît.

Pour voir la version minifiée en local : `scripts/construire-site.sh /tmp/site`, puis servir `/tmp/site`.
Les tests se lancent sur les sources du dépôt (`tests/nouveautes/audience.mjs` lit le texte de `sw.js`, que la minification change).

## Pages de recettes

`scripts/pages/generer.mjs`, lancé par `construire-site.sh`, ajoute au site construit une page par recette du catalogue
(`/recette/<id>/`), la liste (`/recettes/`) et `sitemap.xml`. Elles servent aux moteurs de recherche et aux aperçus de liens ;
rien de tout cela n'est dans le dépôt ni chargé par l'appli.

- Les scripts de l'appli tournent dans un faux navigateur, avec le catalogue en ligne : quantités, noms, verres et crédits
  sont ceux des fiches. Le HTML est dans `scripts/pages/modele.js`, le style dans `scripts/pages/pages.css` (recopié dans chaque page).
- Chaque page porte ses données `Recipe` (schema.org) et sa propre image d'aperçu : la photo recadrée en 4:3, ou le dessin du verre.
  Jamais de note inventée. Les photos passent par `sharp` (version figée dans `construire-site.sh`).
- Le site est refait chaque nuit pour suivre les recettes ajoutées ou corrigées dans la base. Si la base ne répond pas, la construction
  de la nuit échoue et le site en place reste ; après une poussée sur `main`, le catalogue de `data.js` sert de secours.
- Une recette sans page (ajoutée ou publiée dans la journée) : `404.html` ouvre sa fiche dans l'appli.
- Les créations publiées par les membres ont aussi leur page. Celle-ci demande à la base, à l'ouverture, si la recette est toujours
  publiée et sous quel nom : retirée ou masquée, elle affiche « Recette retirée » et `noindex` sans attendre la nuit. Le fichier
  (et la photo recadrée) part à la construction suivante ; pour l'enlever tout de suite, Actions › Mise en ligne › Run workflow.
  Le nom affiché n'est ni dans le titre, ni dans la description, ni dans les données schema.org.
- Sur un appareil qui a déjà l'appli, `sw.js` ouvre la fiche au lieu de la page, même hors ligne.

À la première mise en ligne : ajouter `zeste-cocktail.fr` dans Google Search Console (validation par une entrée TXT chez OVH), puis y donner
`https://zeste-cocktail.fr/sitemap.xml`.

## Publier une nouvelle version

1. Modifier les fichiers.
2. Dans `sw.js`, changer `VERSION` (par exemple `zeste-0.15.1`), et `APP_VERSION` dans `app.js`.
   Numérotation : la 1.0.0 est la première version publique ; ensuite 1.0.x pour une correction, 1.x.0 pour une nouveauté.
   Si les recettes ou ingrédients de départ changent, augmenter `DATA_VERSION` dans `data.js` : les appareils récupèrent alors les nouveautés sans toucher aux recettes modifiées par l'utilisateur.
3. Pousser sur la branche `main`. Le workflow « Mise en ligne » publie le site en deux minutes environ.

Les appareils qui ont déjà l'appli affichent alors « Une nouvelle version de Zeste est prête », avec un bouton pour mettre à jour.

## Adresse du site

Zeste est servi par GitHub Pages sur `https://zeste-cocktail.fr/` (domaine chez OVH), en remplacement de `noway-pe.github.io/Zeste/`
(adresse d'origine, du temps où le dépôt était sur le compte personnel NoWay-pe). Le dépôt est depuis le 28 décembre 2026 dans
l'organisation GitHub Zeste-Cocktail : <https://github.com/Zeste-Cocktail/Zeste>.
La bascule a été faite le 9 décembre 2026, en deux temps, car les données de l'appareil sont liées à l'adresse du site et ne la suivent pas :
1. Version avec le bandeau « Zeste déménage » (affiché seulement sur l'ancienne adresse) : chacun ouvre l'appli, la met à jour et se connecte à un compte.
2. Fichier `CNAME` (contenu : `zeste-cocktail.fr`) à la racine, une fois la zone DNS OVH en place : GitHub Pages sert alors le domaine
   et redirige l'ancienne adresse. L'appli déjà installée tourne encore depuis son cache sur l'ancienne adresse (bandeau compris) :
   elle est à réinstaller depuis la nouvelle.

Zone DNS OVH : 4 entrées A sur le domaine nu (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`),
4 entrées AAAA (`2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`), `www` en CNAME vers `zeste-cocktail.github.io.`
(l'organisation propriétaire du dépôt, sans le nom du dépôt).
Dans la zone OVH, ne pas toucher aux entrées MX (boîte contact@), aux entrées de Brevo (authentification du domaine d'envoi) ni à DNSSEC.
Supabase › Authentication › URL Configuration : Site URL `https://zeste-cocktail.fr/`, et les deux adresses dans les Redirect URLs.

## Sauvegarde du catalogue

- Sauvegarde du catalogue : l'offre gratuite de Supabase n'en fait aucune. Chaque lundi, GitHub Actions copie les quatre tables du catalogue
  (une ligne JSON par entrée) et les photos rangées dans l'espace `photos` sur la branche `sauvegardes`, seulement si quelque chose a changé.
  Lecture avec la clé publique, comme l'appli : aucun secret, aucune donnée perso. Une sauvegarde à la demande : Actions › Sauvegarde du catalogue › Run workflow.

## Vérifier une mise en ligne

- `https://zeste-cocktail.fr/sw.js` doit montrer la nouvelle `VERSION`.
- Ouvrir l'appli installée : le message « Une nouvelle version de Zeste est prête » apparaît ; après la mise à jour, Données › À propos affiche `APP_VERSION`.
- Un script SQL lié à la version (voir l'en-tête du script, « à lancer avant de mettre en ligne la 0.xx ») doit avoir été lancé dans Supabase **avant** de pousser sur `main`.
