/* Pages de recettes : le HTML de chaque page. Ce fichier est lu par generer.mjs dans le même contexte que l'appli, après app.js :
   il se sert donc de ses fonctions (quantités, noms, verres, crédits), et une page dit toujours la même chose que la fiche.
   Rien ici n'est chargé par l'appli. Toutes les données passent par T (échappement et espaces insécables). */
const PG_SITE = 'https://zeste-cocktail.fr';
const PG_UMAMI = '0ec02475-bbc2-4c43-8b4d-1d2ed3aba48b';
const T = s => esc(zZ(s).replace(PUNCT, NBSP));
const pgPath = r => `/recette/${r.id}/`;
const pgLow = s => s.charAt(0).toLowerCase() + s.slice(1);
const pgCut = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,;:]+\S*$/, '') + '…';
/* JSON-LD : « < » écrit \u003c, pour qu'aucun texte ne puisse fermer la balise script. */
const pgLD = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const pgLogo = '<svg width="26" height="26" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="22" fill="#8A2F6E"/><path d="M82 21C66 27 50 20 34 21C20 22 13 31 18 42C30 37 44 43 58 41C68 39.5 76 41 82 40ZM18 60C24 59 32 60.5 42 59C56 57 70 63 82 58C87 69 80 78 66 79C50 80 34 73 18 79Z" fill="#F7B733"/><path d="M82 21C76 23 71 24 66 24C58 31 51 36 44 41.4C49 42 53 42 57 41C66 35 74 27 82 21Z" fill="#5A1038" opacity=".28"/><path d="M82 21C76 24 71 28 66 32C50 44 34 52 18 60V79C34 71 50 64 66 52C71 48 77 43 82 40Z" fill="#FFE9BE"/></svg>';
const pgLegal = "L'abus d'alcool est dangereux pour la santé, à consommer avec modération.";
const pgYield = r => servCfg(r).fmt(servCfg(r).base);
const pgAlc = r => { const a = estAbv(r); return isNA(r) ? 'Sans alcool' : a == null ? '' : `Environ ${a} % vol.`; };
/* Une ligne d'ingrédient en une phrase, pour les moteurs de recherche. */
const pgIng = row => zZ(`${fmtQty(row, 1)} ${rowName(row)}`.trim()) + (row.opt ? ' (facultatif)' : '');

/* Création d'un membre : la page n'est refaite que la nuit, mais un retrait ou un nouveau nom affiché se voit tout de suite.
   À l'ouverture, la page demande si la recette est toujours publiée ; sans réponse, elle reste telle quelle. */
const pgLive = id => `
<script>fetch('${SB.url}/rest/v1/community_recipes?select=author_name&hidden=is.false&id=eq.${id}',{headers:{apikey:'${SB.key}'}}).then(function(r){return r.ok?r.json():null}).then(function(l){if(!Array.isArray(l))return;function go(){if(l.length){var n=l[0].author_name;document.querySelectorAll('.qui').forEach(function(e){if(e.dataset.n!==(n||''))e.textContent=n?e.dataset.p+n:e.dataset.s});return}
var m=document.createElement('meta');m.name='robots';m.content='noindex';document.head.appendChild(m);document.title='Recette retirée | Zeste Cocktail';document.querySelectorAll('script[type="application/ld+json"]').forEach(function(e){e.remove()});document.querySelector('main').innerHTML='<h1>Recette retirée</h1><p>Cette création n\\'est plus publiée. <a href="/recettes/">Toutes les recettes</a></p>'}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()}).catch(function(){})</script>`;
/* Avis publics : lus dans la base à l'ouverture de la page (un avis retiré disparaît donc tout de suite), les 5 plus récents, écrits avec
   textContent. Sans avis ou sans réponse, la section reste cachée. Le lien ouvre la fiche, où se trouvent les autres et « Signaler ». */
const pgAvis = id => `
<section id="avis" hidden><h2>Avis</h2><div class="rvs"></div><p class="rv-foot"><a href="/#/recette/${id}"></a> <span>Avis relus avant publication, du plus récent au plus ancien. Aucun n'est payé ni récompensé.</span></p></section>`;
const pgAvisLu = id => `<script>fetch('${SB.url}/rest/v1/reviews?select=author_name,stars,body,published_at&hidden=is.false&recipe_id=eq.${id}&order=published_at.desc,id.desc&limit=5',{headers:{apikey:'${SB.key}',Prefer:'count=exact'}}).then(function(r){if(!r.ok)return;var n=+(r.headers.get('content-range')||'').split('/')[1]||0;return r.json().then(function(l){if(!Array.isArray(l)||!l.length)return;
var s=document.getElementById('avis'),b=s.querySelector('.rvs');function e(t,x,c){var k=document.createElement(t);k.textContent=x;if(c)k.className=c;return k}
l.forEach(function(v){var a=document.createElement('article'),d=e('p','','by'),f=String(v.stars).replace('.',',');a.append(e('p',v.body));d.append(e('b',v.author_name),' ');var t=e('span',f+'\\u00a0★','st');t.setAttribute('aria-label',f+' sur 5');d.append(t,' ',e('span',new Date(v.published_at).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'})));a.append(d);b.append(a)});
s.querySelector('a').textContent=n>l.length?'Lire les '+n+' avis dans l\\'appli':'Signaler un avis dans l\\'appli';s.hidden=false})}).catch(function(){})</script>`;
const pgWho = (r, avant, sans) => `<span class="qui" data-n="${esc(r.author)}" data-p="${esc(avant)}" data-s="${esc(sans)}">${T(r.author ? avant + r.author : sans)}</span>`;

/* Alcools de base, dans l'ordre de la liste. Une recette va dans le premier rayon qui correspond à ce qui apporte l'alcool. */
const PG_RAYONS = ['Gin', 'Rhum', 'Vodka', 'Whisky', 'Tequila et mezcal', 'Cognac et brandy', 'Vins, bulles et vermouths', 'Liqueurs et autres alcools', 'Sans alcool'];
function pgRayon(r) {
  if (isNA(r)) return 'Sans alcool';
  let best = null, max = 0;
  const alc = {};
  r.ings.forEach(row => {
    const i = S.ings[row.id]; if (!i || !(+i.abv > 0) || row.opt) return;
    const ml = row.unit === 'à compléter' ? 90 : (ML[row.unit] != null ? qMid(row) * ML[row.unit] : 0);
    const t = norm([i.sub, i.cat, i.name].join(' '));
    const k = i.fam === 'Spiritueux' ? (/\bgin\b/.test(t) ? 'Gin' : /rhum|cachaca/.test(t) ? 'Rhum' : /vodka/.test(t) ? 'Vodka' : /whisk|bourbon|rye|scotch/.test(t) ? 'Whisky'
      : /tequila|mezcal/.test(t) ? 'Tequila et mezcal' : /cognac|brandy|armagnac|calvados|pisco/.test(t) ? 'Cognac et brandy' : 'Liqueurs et autres alcools')
      : /vin|champagne|prosecco|cremant|vermouth|porto|xeres|sherry|cava|lillet/.test(norm(i.fam + ' ' + t)) ? 'Vins, bulles et vermouths' : 'Liqueurs et autres alcools';
    alc[k] = (alc[k] || 0) + ml * i.abv / 100;
  });
  Object.entries(alc).forEach(([k, v]) => { if (v > max) { max = v; best = k; } });
  return best || 'Liqueurs et autres alcools';
}

function pgPage({ path, title, desc, img, body, ld, app, color, type, cm, fin }) {
  const url = PG_SITE + path;
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type || 'article'}">
<meta property="og:site_name" content="Zeste Cocktail">
<meta property="og:locale" content="fr_FR">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title.replace(/ \| Zeste Cocktail$/, ''))}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${PG_SITE}${img.src}">
<meta property="og:image:width" content="${img.w}">
<meta property="og:image:height" content="${img.h}">
<meta property="og:image:alt" content="${esc(img.alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#F4F2F3" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131113" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/icons/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/fonts/karla-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/big-shoulders-display-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>${PG_CSS}</style>
${ld.map(pgLD).join('\n')}
<!-- Mesure d'audience sans cookie : la page compte sous un nom général (jamais la recette), et le refus choisi dans l'appli s'applique ici. -->
<script defer src="https://cloud.umami.is/script.js" data-website-id="${PG_UMAMI}" data-auto-track="false" data-domains="zeste-cocktail.fr" data-exclude-search="true" data-exclude-hash="true" data-do-not-track="true"></script>
<script>addEventListener('load',function(){try{if(!window.umami||localStorage.getItem('umami.disabled'))return;var r=document.referrer&&new URL(document.referrer);umami.track(function(p){return Object.assign({},p,{url:'/page/${path === '/recettes/' ? 'liste' : 'recette'}',title:'',referrer:r&&r.origin!==location.origin?r.origin:'',tag:'page'})})}catch(e){}})</script>${cm ? pgLive(cm) : ''}
</head>
<body${color ? ` style="${cVars({ color })}"` : ''}>
<header class="top"><div class="w"><a class="brand" href="/">${pgLogo}Zeste</a><nav aria-label="Site"><a href="/recettes/">Toutes les recettes</a></nav></div></header>
<main class="w">
${body}
<aside class="app"><h2>${T(app.h)}</h2><p>${T(app.p)}</p><p class="acts"><a class="btn primary" href="${app.href}">${app.b}</a></p></aside>
</main>
<footer class="w"><p>${pgLegal}</p><p>Zeste Cocktail s'adresse aux personnes majeures. <a href="/">Ouvrir l'appli</a> · <a href="/recettes/">Toutes les recettes</a> · <a href="mailto:${ZESTE_CONTACT}">Contact</a></p><p>Mentions légales et confidentialité${NBSP}: dans l'appli, page Données. Aucun cookie, et une mesure d'audience anonyme qui se refuse au même endroit.</p></footer>${fin ? '\n' + fin : ''}
</body>
</html>
`;
}

const pgLinks = (t, id, list) => list.length ? `<section><h2 id="${id}">${t}</h2><ul class="links">${list.map(v => `<li style="${cVars(v)}"><a href="${pgPath(v)}">${glassSVG(v)}<span>${T(v.name)}<small>${T([...new Set(v.ings.filter(x => !x.opt).map(rowName))].slice(0, 3).join(', '))}</small></span></a></li>`).join('')}</ul></section>` : '';

function pgRecipe(r) {
  const gl = garnLabel(r), par = parentOf(r), vars = allVariantsOf(r), near = nearTo(r, 6), photo = okPhoto(r.photo), alc = pgAlc(r), c = r.photoCredit;
  const main = r.ings.filter(x => !x.opt).map(pgIng), src = sourceURL(r);
  const kind = isNA(r) ? 'recette du cocktail sans alcool' : 'recette du cocktail';
  const title = r.community ? `${zZ(r.name)} : création d'un membre, recette du cocktail${isNA(r) ? ' sans alcool' : ''} | Zeste Cocktail` : `${zZ(r.name)}${/cocktail/i.test(r.name) ? (isNA(r) ? ' : recette sans alcool' : ' : la recette') : ' : ' + kind} | Zeste Cocktail`;
  const desc = pgCut(`${zZ(r.name)} : ${main.join(', ')}. ${r.method}, ${pgLow(r.glass)}. ${alc}`.replace(/\s+/g, ' ').trim(), 158);
  const img = { src: `${pgPath(r)}${photo ? 'photo.jpg' : 'apercu.png'}`, w: photo ? 800 : 1200, h: photo ? 600 : 630, alt: photo ? `Photo du cocktail ${r.name}` : `Dessin du cocktail ${r.name}` };
  const notes = zZ(r.note || '').split('\n').map(x => x.trim()).filter(Boolean);
  const facts = [['Méthode', r.method + (isEasy(r) ? ' · Facile' : '')], ['Verre', r.glass], ['Garniture', gl || 'Aucune'], ...(r.rim ? [['Bord du verre', rimLabel(r.rim)]] : []), ...(alc ? [['Degré estimé', alc]] : []), ['Quantité', pgYield(r)]];
  const ings = r.ings.map(row => {
    const ing = S.ings[row.id], info = [];
    if (row.tip) info.push(row.tip);
    if (row.sub && ing) info.push(`Tout « ${ing.cat} » convient`);
    if (row.alts && row.alts.length) info.push('Ou : ' + row.alts.map(a => altTxt(a, 1)).join(' ; '));
    return `<li><span class="q">${T(fmtQty(row, 1))}</span><span class="nm">${T(rowName(row))}${row.opt ? ' <em>facultatif</em>' : ''}${info.map(x => `<small>${T(x)}</small>`).join('')}</span></li>`;
  }).join('');
  const avg = avgOf(r); // seulement à partir de 5 comptes : la note donnée aux moteurs de recherche est toujours celle qui est affichée
  const taste = TASTE.filter(([k]) => r.flavor && r.flavor[k] != null);
  const ld = [{
    '@context': 'https://schema.org', '@type': 'Recipe', name: zZ(r.name), url: PG_SITE + pgPath(r), inLanguage: 'fr', image: [PG_SITE + img.src], description: desc,
    author: { '@type': 'Organization', name: 'Zeste Cocktail', url: PG_SITE + '/' },
    recipeCategory: isNA(r) ? 'Cocktail sans alcool' : 'Cocktail', recipeYield: pgYield(r),
    ...(avg ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: avg.score, ratingCount: avg.n, bestRating: 5, worstRating: .5 } } : {}),
    ...(r.tags.length ? { keywords: r.tags.join(', ') } : {}),
    recipeIngredient: r.ings.map(pgIng),
    ...(r.steps.length ? { recipeInstructions: r.steps.map(s => ({ '@type': 'HowToStep', text: zZ(s) })) } : {})
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Recettes', item: PG_SITE + '/recettes/' }, { '@type': 'ListItem', position: 2, name: zZ(r.name), item: PG_SITE + pgPath(r) }]
  }];
  const body = `<article>
<div class="hero"><div class="pic">${photo ? `<img src="${img.src}" width="800" height="600" alt="${esc(img.alt)}">` : glassSVG(r, true)}</div>${photo && c && c.by ? `<p class="credit">Photo${NBSP}: ${r.community ? pgWho(r, '', 'un ancien membre') : creditWho(c)}${c.lic ? ' · ' + licHTML(c.lic) + ', recadrée' : ''}</p>` : ''}</div>
<div class="head"><p class="orig">${src ? `<a href="${esc(src)}" rel="noopener noreferrer">${T(origLabel(r))}</a>` : r.community ? pgWho(r, 'Création de ', "Création d'un ancien membre") : T(origLabel(r))}</p><h1>${T(r.name)}</h1>${r.subtitle ? `<p class="subtitle">${T(r.subtitle)}</p>` : ''}${avg ? `<p class="avg"><b>${fmtRating(avg.score)}</b> <span class="st" aria-hidden="true">★</span><span class="sr"> sur 5 en moyenne</span> <span>${avg.n}${NBSP}notes</span></p>` : ''}${par ? `<p>Variante de <a href="${pgPath(par)}">${T(par.name)}</a></p>` : ''}
<dl class="facts">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${T(b)}</dd></div>`).join('')}</dl></div>
<section class="ing"><h2>Ingrédients</h2><ul class="ings">${ings}</ul><p class="acts"><a class="btn" href="/#/recette/${r.id}">Changer les quantités dans l'appli</a></p></section>
<div class="suite">${r.steps.length ? `<section><h2>Préparation</h2><ol class="steps">${r.steps.map(s => `<li><span>${T(s)}</span></li>`).join('')}</ol></section>` : ''}
${notes.length ? `<section><h2>Notes</h2><ul class="notes">${notes.map(x => `<li>${T(x)}</li>`).join('')}</ul></section>` : ''}
${taste.length ? `<section><h2>Profil de goût</h2><dl class="taste">${taste.map(([k, l]) => `<div><dt>${esc(l)}</dt><dd><span class="pips" aria-hidden="true">${[1, 2, 3, 4, 5].map(n => `<i${n <= r.flavor[k] ? ' class="on"' : ''}></i>`).join('')}</span><span>${esc(r.flavor[k])} sur 5</span></dd></div>`).join('')}</dl></section>` : ''}</div>
</article>${pgAvis(r.id)}
${pgLinks('Variantes', 'variantes', vars)}
${pgLinks('Dans le même esprit', 'proches', near)}`;
  return pgPage({ path: pgPath(r), title, desc, img, body, ld, color: r.color, cm: r.community ? r.id : '', fin: pgAvisLu(r.id), app: {
    h: 'Et avec ce que contient déjà le bar ?', p: "L'appli Zeste indique les cocktails réalisables avec les bouteilles présentes, ceux auxquels il ne manque qu'un ingrédient, et prépare la liste de courses. Gratuite, sans publicité et sans inscription.",
    href: `/#/recette/${r.id}`, b: 'Ouvrir cette recette dans Zeste' } });
}

function pgIndex(recs) {
  const by = new Map(PG_RAYONS.map(k => [k, []]));
  by.set('Créations des membres', []);
  recs.forEach(r => by.get(r.community ? 'Créations des membres' : pgRayon(r)).push(r));
  const rayons = [...by].filter(([, l]) => l.length).map(([k, l]) => [k, l.slice().sort(byRecName)]), slug = k => norm(k).replace(/[^a-z]+/g, '-');
  const body = `<div class="intro"><h1>Recettes de cocktails</h1><p>${recs.length} recettes en français, avec les dosages, le verre et la préparation : les classiques, leurs variantes et des cocktails sans alcool.</p>
<nav class="jump" aria-label="Alcools">${rayons.map(([k, l]) => `<a href="#${slug(k)}">${T(k)} <span>${l.length}</span></a>`).join('')}</nav></div>
${rayons.map(([k, l]) => `<section><h2 id="${slug(k)}">${T(k)}</h2><ul class="names">${l.map(r => `<li style="${cVars(r)}"><a href="${pgPath(r)}">${T(r.name)}</a></li>`).join('')}</ul></section>`).join('\n')}`;
  return pgPage({ path: '/recettes/', title: `${recs.length} recettes de cocktails, avec et sans alcool | Zeste Cocktail`, type: 'website',
    desc: `${recs.length} recettes de cocktails classées par alcool : gin, rhum, vodka, whisky, tequila… Dosages précis, verre, garniture et préparation étape par étape.`,
    img: { src: '/icons/og.png', w: 1200, h: 630, alt: 'Zeste Cocktail' }, body,
    ld: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'Recettes de cocktails', numberOfItems: recs.length, itemListElement: recs.slice().sort(byRecName).map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: PG_SITE + pgPath(r) })) }],
    app: { h: 'Lesquels sont réalisables ce soir ?', p: "Dans l'appli Zeste, il suffit de cocher les bouteilles du bar : elle montre les cocktails possibles tout de suite, et ceux auxquels il ne manque qu'un ingrédient. Gratuite, sans publicité et sans inscription.", href: '/', b: 'Ouvrir Zeste' } });
}

/* Tout ce que generer.mjs écrit : pages, photos à recadrer, dessins à convertir, dates pour le plan du site. */
function pagesRecettes() {
  S = seed();
  const recs = RECIPES.filter(r => /^[a-z0-9-]+$/.test(r.id) && r.ings.length);
  const bg = r => mixHex(Verres.fond(okColor(r.color)), CARD.s2, .2);
  return {
    list: pgIndex(recs),
    recipes: recs.map(r => ({
      id: r.id, html: pgRecipe(r), photo: okPhoto(r.photo), py: +r.photoPy || 0, at: ((r.community ? CM.rows : CAT_ROWS ? CAT_ROWS.recipes : []).find(x => x.id === r.id) || {}).updated_at || '',
      svg: okPhoto(r.photo) ? '' : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" color="${CARD.fg}"><rect width="1200" height="630" fill="${bg(r)}"/>${Verres.seul(drinkOf(r), false, 'width="1200" height="630"')}</svg>`
    }))
  };
}
