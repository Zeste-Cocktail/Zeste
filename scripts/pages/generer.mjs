#!/usr/bin/env node
/* Zeste : une page par recette du catalogue, pour les moteurs de recherche et les aperçus de liens.
     /recette/<id>/     la recette complète, lisible sans JavaScript ; « Ouvrir dans Zeste » mène à la fiche de l'appli
     /recettes/         la liste, par alcool, puis les créations publiées par les membres
     /sitemap.xml       le plan du site
   Les scripts de l'appli sont chargés ici tels quels (avec un faux navigateur) : quantités, noms et crédits sont ceux de la fiche.
   Le catalogue vient de la base en ligne (clé publique, lecture seule). Sans réponse après plusieurs essais, celui de data.js
   le remplace, sauf avec CATALOGUE_EN_LIGNE=oui : la construction échoue alors, et le site déjà en ligne reste en place.
   Usage : node scripts/pages/generer.mjs <dossier du site>        (appelé par scripts/construire-site.sh)
   Pour les tests, CATALOGUE=<dossier> lit recipes.json, ingredients.json, preps.json, collections.json et, s'il existe,
   community_recipes.json et trends.json (notes moyennes) au lieu de la base.
   sharp (recadrage des photos) est cherché dans NODE_PATH ou à côté de ce script. */
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url)), RACINE = path.resolve(ICI, '../..'), SORTIE = path.resolve(process.argv[2] || path.join(RACINE, '_site'));
const sharp = createRequire(import.meta.url)('sharp');
const lire = (...p) => fs.readFile(path.join(...p), 'utf8');

/* ---------- les scripts de l'appli, dans un faux navigateur ---------- */
/* Objet qui accepte tout (lecture, appel, construction) et ne fait rien. */
const rien = new Proxy(function () { }, {
  get: (_, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () { } : k === 'then' ? undefined : k === 'length' ? 0 : rien,
  set: () => true, has: () => true, apply: () => rien, construct: () => rien, deleteProperty: () => true
});
async function chargerAppli() {
  const adresse = new URL('https://zeste-cocktail.fr/');
  const ctx = { console: { log() { }, warn() { }, error() { }, info() { }, debug() { } }, URL, URLSearchParams, TextEncoder, TextDecoder, structuredClone, Intl, AbortController,
    location: { href: adresse.href, origin: adresse.origin, host: adresse.host, hostname: adresse.hostname, pathname: '/', search: '', hash: '', reload() { } },
    fetch: () => new Promise(() => { }), // rien ne part vers la base depuis l'appli : le catalogue est lu plus bas
    setTimeout: () => 0, setInterval: () => 0, clearTimeout() { }, clearInterval() { }, requestAnimationFrame: () => 0, queueMicrotask() { },
    navigator: { userAgent: '', language: 'fr', languages: ['fr'], onLine: false, maxTouchPoints: 0 },
    addEventListener() { }, removeEventListener() { }, matchMedia: () => ({ matches: false, addEventListener() { } }) };
  for (const k of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'history', 'caches', 'crypto', 'screen', 'Node', 'NodeFilter', 'MutationObserver', 'IntersectionObserver', 'ResizeObserver', 'Image', 'Blob', 'File', 'FileReader', 'FontFace', 'Path2D', 'HTMLElement', 'CSS', 'BroadcastChannel', 'WebSocket', 'getComputedStyle']) ctx[k] = rien;
  ctx.window = ctx.self = ctx.globalThis = ctx;
  vm.createContext(ctx);
  const html = await lire(RACINE, 'index.html');
  for (const [, f] of html.matchAll(/<script src="([\w-]+\.js)"><\/script>/g)) vm.runInContext(await lire(RACINE, f), ctx, { filename: f });
  const css = (await lire(ICI, 'pages.css')).replace(/\n+/g, '');
  vm.runInContext(`const PG_CSS = ${JSON.stringify(css)};`, ctx);
  vm.runInContext(await lire(ICI, 'modele.js'), ctx, { filename: 'modele.js' });
  return { ctx, dire: code => vm.runInContext(code, ctx) };
}

/* ---------- le catalogue ---------- */
const pause = ms => new Promise(r => setTimeout(r, ms));
async function recuperer(url, opt = {}, essais = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      return r;
    } catch (e) { if (i >= essais) throw new Error(`${new URL(url).pathname} : ${e.message}`); await pause(1500 * i); }
  }
}
async function catalogue(appli) {
  const tables = JSON.parse(appli.dire('JSON.stringify(CAT_TABLES)')), sb = JSON.parse(appli.dire('JSON.stringify(SB)'));
  if (process.env.CATALOGUE) {
    const f = async t => JSON.parse(await lire(process.env.CATALOGUE, t + '.json'));
    return { ...Object.fromEntries(await Promise.all(tables.map(async t => [t, await f(t)]))), membres: await f('community_recipes').catch(() => []), notes: await f('trends').catch(() => []) };
  }
  const PAR = 1000; // la base rend 1 000 lignes au plus par demande
  const table = async (t, q = 'select=*', tri = 'id') => {
    const l = [];
    for (let d = 0; ; d += PAR) {
      const p = await (await recuperer(`${sb.url}/rest/v1/${t}?${q}&order=${tri}.asc&limit=${PAR}&offset=${d}`, { headers: { apikey: sb.key } })).json();
      l.push(...p); if (p.length < PAR) return l;
    }
  };
  const [membres, notes, ...l] = await Promise.all([table('community_recipes', 'select=id,author,author_name,data,published_at,updated_at&hidden=is.false'), table('trends', 'select=kind,recipe_id,accounts,score&kind=eq.liked', 'recipe_id'), ...tables.map(t => table(t))]);
  return { ...Object.fromEntries(tables.map((t, i) => [t, l[i]])), membres, notes };
}

/* ---------- écriture ---------- */
const appli = await chargerAppli();
let enLigne = false;
try {
  const c = await catalogue(appli); c.stamp = 'pages';
  appli.ctx.pgCatalogue = JSON.stringify(c);
  if (!appli.dire('validCatalog(JSON.parse(pgCatalogue))')) throw new Error('catalogue vide ou incomplet');
  appli.dire("CM.rows = JSON.parse(pgCatalogue).membres; CM.stamp = 'pages'; TR.rows = JSON.parse(pgCatalogue).notes; applyCatalog(JSON.parse(pgCatalogue))"); // applyCatalog ajoute aussi les créations publiées (cmApply)
  enLigne = true;
} catch (e) {
  if (process.env.CATALOGUE || process.env.CATALOGUE_EN_LIGNE === 'oui') throw e;
  console.warn(`::warning::Pages de recettes : base en ligne illisible (${e.message}), catalogue de data.js utilisé.`);
}
const pages = JSON.parse(appli.dire('JSON.stringify(pagesRecettes())'));
if (pages.recipes.length < 100) throw new Error(`${pages.recipes.length} recettes seulement : catalogue incomplet.`);

/* Les photos ont la forme d'une croix (cadre paysage et cadre portrait, coins unis) : la page n'en montre que le cadre paysage, 4:3,
   avec le même décalage vertical que dans l'appli. */
async function photo(r, dossier) {
  const src = r.photo.startsWith('photos/') ? await fs.readFile(path.join(RACINE, r.photo)) : Buffer.from(await (await recuperer(r.photo)).arrayBuffer());
  const { width: W, height: H } = await sharp(src).metadata(), h = Math.min(H, Math.round(W * .75)), top = Math.max(0, Math.min(H - h, Math.round(H / 2 + r.py * H - h / 2)));
  await sharp(src).extract({ left: 0, top, width: W, height: h }).resize(800, 600, { fit: 'cover' }).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(dossier, 'photo.jpg'));
}
const file = [...pages.recipes];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let r; (r = file.shift());) {
    const d = path.join(SORTIE, 'recette', r.id);
    await fs.mkdir(d, { recursive: true });
    if (r.photo) await photo(r, d); else await sharp(Buffer.from(r.svg)).png({ palette: true, compressionLevel: 9 }).toFile(path.join(d, 'apercu.png'));
    await fs.writeFile(path.join(d, 'index.html'), r.html);
  }
}));
await fs.mkdir(path.join(SORTIE, 'recettes'), { recursive: true });
await fs.writeFile(path.join(SORTIE, 'recettes', 'index.html'), pages.list);
const site = 'https://zeste-cocktail.fr', url = (p, at) => `<url><loc>${site}${p}</loc>${at ? `<lastmod>${at.slice(0, 10)}</lastmod>` : ''}</url>`;
await fs.writeFile(path.join(SORTIE, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[url('/'), url('/recettes/'), ...pages.recipes.map(r => url(`/recette/${r.id}/`, r.at))].join('\n')}\n</urlset>\n`);
console.log(`Pages de recettes : ${pages.recipes.length} (catalogue ${enLigne ? 'en ligne' : 'de data.js'}), ${pages.recipes.filter(r => r.photo).length} avec photo.`);
process.exit(0); // l'appli chargée plus haut peut laisser une attente ouverte
