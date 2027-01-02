# Publications pour tous, avis, notes moyennes et tendances

## Publications pour tous

- Base (`supabase/communaute.sql`) et appli (`communaute.js`). Une création n'est visible de tous qu'après validation
  par un modérateur ou l'admin (modération avant publication).
- Dans l'appli :
  - Catalogue : les recettes publiées (lues sans compte, masquées exclues) entrent dans le catalogue comme recettes de départ
    (`community: true`, « Création de <nom> », filtre Origine › Communauté), avec la même empreinte que le catalogue (dernière date et
    nombre) et une copie dans IndexedDB (clé `community`). Pas de message à chaque nouvelle publication. Une recette retirée ou masquée
    reste chez ceux qui l'avaient dans une liste, notée, commentée ou aux courses (copie gardée, `keptOf: 'cm:<id>'`), et redevient
    la recette publiée si elle revient sans avoir été modifiée.
  - Créateur : section « Publier pour tous » sur la fiche d'une création perso (pas une version, ni la recette d'un autre barman) :
    récapitulatif, nom affiché, case de certification et licence, lien vers les Conditions d'utilisation. Les ingrédients créés sur
    l'appareil bloquent la publication (inconnus des autres). La photo part d'abord dans l'espace du compte (synchronisation).
    La création garde `pubId` (identifiant publié) et `pubSig` (empreinte de ce qui est parti, pour proposer « Envoyer la modification »).
    Sa copie publiée n'entre pas dans son propre catalogue (pas de doublon). États sur la fiche et dans Données › Mes publications.
  - Accord facultatif pour les bars : case sous la certification (jamais cochée d'avance, la publication n'en dépend pas), puis sur la
    fiche de la recette publiée, où il se donne ou se retire sans modération. La file de modération le signale.
  - Nom affiché : Données › Compte (`cmNameHTML`), proposé aussi comme prénom de party (le prénom de party ne change pas le nom affiché).
  - Modération (`renderMod`, Données › Modération, réservé aux modérateurs) : file « À valider » avec l'aperçu de la fiche, motif et réponse
    à l'auteur ; signalements groupés par recette (réafficher, masquer, classer, retirer) ; nom choquant remis à zéro. À la validation, l'appli
    du modérateur copie la photo dans `photos/communaute/<id>-<date>.<ext>` et efface l'ancienne photo publique de la recette.
  - Pastille sur Données : décisions pas encore vues (créateur), demandes et recettes signalées en attente (modération). Interrogation au
    démarrage, à la connexion et au retour dans l'appli après 10 minutes. Pas d'e-mail.
  - Pages : Conditions d'utilisation (`renderTerms`, lien en bas de chaque écran), section « Publications pour tous » de Confidentialité.
- Nom affiché : `profiles.public_name`, 2 à 30 caractères, mots réservés refusés (`name_ok`), jamais l'e-mail. Les noms ne sont pas uniques.
  `profiles.verified` (badge, plus tard) n'est modifiable que par l'éditeur : le compte n'a le droit de modifier que `display_name`,
  `privacy`, `public_name`, `trends` et `updated_at` (droits par colonne, posés aussi par `comptes.sql` et `securite.sql`).
- Parcours, tout par fonctions `security definer` appelables avec un compte seulement :
  - `community_bars(recipe, ok)` : l'auteur donne ou retire l'accord pour les bars sur sa recette publiée ; une modification en attente
    qui portait un choix est alignée. `updated_at` ne change pas.
  - `community_submit(data, consent, recipe, bars)` (`bars` facultatif : vide, l'accord reste comme il est) : demande de publication ou de modification, avec la certification et la licence
    accordée à Zeste (`consent_at`). 5 demandes en attente par compte, 300 Ko par recette, photo de son propre dossier `user-photos`.
    Une nouvelle demande pour la même recette remplace celle en attente ; une modification laisse la version validée en ligne.
  - `community_cancel(id)` ; `community_remove_request(recipe, motif)` : le retrait se demande avec un motif (10 caractères au moins).
  - `community_decide(id, accept | changes | refuse, code, réponse, photo)` : modérateur ; la photo est d'abord copiée par son appli
    dans `photos/communaute/<id>.<ext>` (espace public). `community_moderate(recipe, hide | show | close | remove)`,
    `community_reset_name(user)` (nom affiché inapproprié).
  - `community_report(recipe, motif, note)` : 20 par jour et par compte ; au 3ᵉ signalement ouvert de comptes différents, la recette est masquée.
- Accord pour les bars : `community_recipes.bars` et `bars_at` (date de l'accord), `community_requests.bars` (choix demandé). Faux par
  défaut ; il tombe quand le nom affiché disparaît (remise à zéro ou compte supprimé), la recette n'ayant plus de nom à citer. Comme le reste
  de la ligne, il est lisible par l'API. Pour lister les recettes proposables à des bars :
  `select id, author_name, data ->> 'name' from public.community_recipes where bars and not hidden;`
  `communaute.sql` est à relancer avant la mise en ligne de l'appli qui en a besoin.
- `community_recipes` : lisible par tous (y compris sans compte) sauf masquée ; l'auteur et la modération voient aussi les masquées.
  `author_name` suit le nom affiché (déclencheur) ; à la suppression du compte, la recette reste avec `author` et `author_name` vides
  (« Création d'un ancien membre ») et les demandes partent.
- Vue `creators` (identifiant, nom affiché) : comptes qui ont au moins une recette publiée visible, pour la future page de profil (`#/barman/<id>`, réservée).
- Nommer un modérateur (SQL Editor) : `insert into public.moderators (user_id) select id from auth.users where email = '…';`
- Ménage (pg_cron, chaque nuit à 4 h 23 UTC) : signalements et demandes traitées de plus d'un an.
- Tests : `tests/party/communaute.test.mjs` (base, lancé par `run.sh`) et `tests/party/communaute.e2e.mjs` (appli en situation, lancé par `e2e.sh`).

## Avis publics

- Base (`supabase/avis.sql`) et appli (`avis.js`). Un avis (texte, étoiles, nom affiché) n'est visible qu'après relecture par un modérateur
  ou l'admin. Un avis par compte et par recette, 10 à 600 caractères, sans lien ; l'auteur d'une création publiée n'en donne pas sur la sienne.
- « Mon avis » a trois réglages. Privé. Amis : vu par les invités d'une party (`S.notes[id].pub`, l'ancien « Public »). Tous : un récapitulatif
  montre ce qui part, puis l'avis est envoyé (`all: true` sur l'appareil, état lu par `reviews_mine()`). Un ancien avis « Public » n'est
  jamais envoyé sans cette étape. « Tous » n'existe ni pour une création perso, ni pour une « ma version », ni pendant une party.
- Lecture sobre : la vue `review_counts` (nombre d'avis par recette) est relue avec le catalogue et gardée dans IndexedDB (clé `avis`). La fiche
  ne demande les deux plus récents que si la recette a des avis, et les garde 10 minutes. La liste complète (fenêtre `avis`) se charge par 30.
  Si la vue n'existe pas (`avis.sql` pas encore lancé), rien ne s'affiche et « Tous » n'est pas proposé.
- Fonctions, toutes avec un compte : `review_submit`, `review_withdraw` (immédiat, sans modération ; sans recette : tous ses avis),
  `review_report` (masqué au 3ᵉ signalement), `reviews_mine` ; pour la modération `reviews_mod`, `review_decide`, `review_moderate`.
  Un refus ou un retrait a toujours un motif, lu par l'auteur sur la fiche.
- `reviews` est lisible par tous sauf les masqués, mais pas la colonne `author` : l'API ne dit pas quel compte a écrit un avis.
  Les demandes et les signalements ne se lisent que par les fonctions.
- Nom : il suit le nom affiché ; « Membre » s'il est remis à zéro, « Ancien membre » quand le compte est supprimé par son auteur ou pour
  inactivité. À la suppression, l'appli propose d'effacer aussi ses avis.
- Suppression d'un compte par un admin (jamais par un modérateur) : bouton sur les cartes de la modération, avec un motif envoyé par e-mail
  (`admin_delete_account`, clé `zeste_brevo` du Vault). Les avis du compte sont effacés ; ses recettes publiées restent sans nom, ou partent si la
  case est cochée. L'admin n'a accès au dossier de photos du compte que le temps de la suppression (`removal_open`).
- Pages du site : les 5 avis les plus récents sont lus dans la base à l'ouverture (`pgAvis`), donc jamais dans les données pour Google.
- Ménage (pg_cron, 4 h 33 UTC) : signalements, demandes traitées et trace des comptes supprimés de plus d'un an.
- Tests : `tests/party/avis.test.mjs` (base), `tests/party/avis.e2e.mjs` (appli), `tests/nouveautes/pages-recettes.mjs` (pages).

## Notes moyennes et tendances

- Base (`supabase/tendances.sql`) et appli (`tendances.js`). Deux rangées sur l'accueil, au-dessus de « Pour vous » :
  « Les plus aimés » (étoiles) et « Préparés en ce moment » (comptes qui ont la recette dans leur carnet depuis 30 jours).
- `trends_compute()` (pg_cron `zeste-tendances`, chaque nuit à 3 h 17 UTC, non appelable par l'API) lit les sections `ratings` et `carnet`
  de `user_data` des comptes qui l'acceptent (`profiles.trends`, vrai par défaut, réglage dans Données › Compte), seulement pour les recettes
  du catalogue non retirées et les publications pour tous non masquées (jamais les créations perso). Une recette n'entre qu'à partir de
  5 comptes, et l'auteur d'une création publiée ne compte pas dans sa note. Le classement des étoiles est une moyenne pondérée (10 notes fictives à 3 ★ :
  une recette notée 5 ★ par 5 comptes ne passe pas devant une recette notée 4,7 ★ par 60) ; la note affichée est la vraie moyenne.
- Note moyenne : les lignes `liked` en donnent une par recette assez notée (900 au plus ; `made` s'arrête à 50). La fiche la montre sous le nom
  (`avgHTML`, « 4,3 ★ 27 notes »), sans lecture de plus ; sous le seuil, rien ne s'affiche. Les étoiles du compte portent le libellé
  « Ma note ». Une « ma version » et la recette d'un hôte de party n'ont pas de moyenne ; une création publiée montre celle de sa copie publique.
  Les pages du site la reprennent la nuit, avec les données `AggregateRating` pour les moteurs de recherche (jamais une note absente de la page).
  Le seuil de 20 avis prévu pour les bars est une autre règle, pas encore codée.
- Table publique `trends` (kind, recipe_id, accounts, score, rank, computed_at), réécrite seulement si le résultat change : l'appli
  la relit avec le catalogue seulement si son empreinte (dernière date et nombre de lignes) a changé, et la garde dans IndexedDB (clé `trends`).
- Une rangée n'apparaît qu'à partir de 8 recettes connues de l'appareil ; avant, l'accueil annonce les tendances « bientôt ».
- Tests : `tests/party/tendances.test.mjs` (base, lancé par `run.sh`) et `tests/party/tendances.e2e.mjs` (appli, lancé par `e2e.sh`).
