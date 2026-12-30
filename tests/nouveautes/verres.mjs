// Dessins des verres (verres.js) : toutes les combinaisons, glaçons qui ne se traversent pas, liste et fiche, image à partager.
// PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/verres.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), PORT = 54372;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png' };
const web = http.createServer((q, s) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(PORT);
let n = 0, ko = 0; const ok = (c, m, d = '') => { n++; if (!c) { ko++; console.log('ÉCHEC :', m, d); } };
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'fr-FR' });
await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); await c.route('https://**', r => r.abort());
const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);

const all = await p.evaluate(() => {
  const keys = ['', ...GARNISH_CUTS.flatMap(([k]) => GARNISH_FRUITS.flatMap(([f]) => [`${k}-${f}`, `${k}-${f}-dry`])), ...GARNISH_OTHERS.map(x => x[0])], rims = [...RIMS.map(x => x[0]), 'Speculoos'], ices = [...ICE.map(x => x[0]), 'petits'], bad = [];
  let count = 0; const see = o => [false, true].forEach(f => { count++; const s = Verres.dessin(o, f), d = new DOMParser().parseFromString(s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml'); if (/NaN|undefined|null|Infinity/.test(s) || d.querySelector('parsererror')) bad.push(JSON.stringify(o)); });
  GLASS_TYPES.forEach(g => { keys.forEach(k => see({ g, c: '#E25A73', k, r: '', i: 'glacons' })); rims.forEach(r => see({ g, c: '#F4F2EA', k: '', r, i: 'sans' })); ices.forEach(i => [0, 1, 'creme'].forEach(m => see({ g, c: '#3A2114', k: '', r: '', i, m, b: 1 }))); });
  return { count, bad, garn: keys.slice(1).filter(k => !Verres.vignette(k).includes('<path') && !Verres.vignette(k).includes('<circle')) };
});
ok(all.count > 1000 && !all.bad.length, `dessins valides (${all.count})`, all.bad.slice(0, 3)); ok(!all.garn.length, 'chaque garniture a sa vignette', all.garn);

/* Glaçons : relus dans le SVG, comparés deux à deux (axes séparateurs), avec une unité de tolérance sur 120 : le contact, pas le chevauchement. */
const ice = await p.evaluate(() => {
  const cubes = (g, i) => [...Verres.dessin({ g, c: '#E25A73', i }).matchAll(/<g transform="translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)"><rect x="-[\d.]+" y="-[\d.]+" width="([\d.]+)"/g)].map(m => m.slice(1).map(Number));
  const pts = ([x, y, a, s]) => { const t = a * Math.PI / 180, h = s / 2; return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([u, v]) => [x + u * Math.cos(t) - v * Math.sin(t), y + u * Math.sin(t) + v * Math.cos(t)]); };
  const depth = (A, B) => { let d = Infinity; for (const q of [A, B]) for (const k of [0, 90]) { const t = (q[2] + k) * Math.PI / 180, pr = c => pts(c).map(([x, y]) => x * Math.cos(t) + y * Math.sin(t)), a = pr(A), b = pr(B); d = Math.min(d, Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b))); } return d; };
  const bad = [], n = {}; GLASS_TYPES.forEach(g => ['peu', 'glacons', 'petits'].forEach(i => { const l = cubes(g, i); n[g + '/' + i] = l.length; l.forEach((a, x) => l.slice(x + 1).forEach(z => { const d = depth(a, z); if (d > 1) bad.push(`${g} ${i} ${d.toFixed(2)}`); })); }));
  return { bad, n };
});
ok(!ice.bad.length, 'glaçons jamais l\'un dans l\'autre', ice.bad); ok(ice.n['Old fashioned/glacons'] === 1, 'old fashioned : un seul gros glaçon'); ok(ice.n['Old fashioned/petits'] > 2, 'old fashioned : petits glaçons si indiqué'); ok(ice.n['Grand contenant/glacons'] > 5, 'grand contenant : plusieurs glaçons');

/* Garniture à cheval sur le bord : une partie derrière la paroi, l'autre devant, pour tout ce qui se fend. */
const bord = await p.evaluate(() => GLASS_TYPES.flatMap(g => ['wheel-lemon', 'wedge-lime', 'zest-orange', 'cherry', 'berry', 'pineapple'].filter(k => { const s = Verres.dessin({ g, c: '#E25A73', k }), n = s.split(/clip-path="url\(#v\d+w\)"/).length - 1; return n !== 1 || Verres.vignette(k).includes('clip-path'); }).map(k => `${g} ${k}`)));
ok(!bord.length, 'garnitures accrochées au bord du verre', bord.slice(0, 5));

/* Préparations maison : un contenant par catégorie, dans la liste comme sur la fiche. */
const prep = await p.evaluate(() => {
  const d = o => prepSVG({ id: 'x', ings: [], color: '#E25A73', ...o }), sans = s => s.replace(/v\d+/g, ''), formes = [...PREP_KINDS, 'Inventée', 'constructor'].map(kind => sans(d({ kind })));
  UI.barTab = 'preps'; navView('bar'); const l = document.querySelectorAll('.prow .lthumb .glass').length, n = S.preps.length;
  openPrep(S.preps[0].id); const f = !!document.querySelector('.prep-page .dhero .glass .halo'); closeSheetRaw(); navView('home');
  return { formes: new Set(formes.slice(0, 4)).size, autre: formes[3] === formes[4] && formes[3] === formes[5], bad: formes.some(s => /NaN|undefined|null/.test(s)), vanille: d({ kind: 'Spiritueux infusés', ings: [{ id: 'gousse-vanille' }] }) !== d({ kind: 'Spiritueux infusés', ings: [{ id: 'citron-entier' }] }), l, n, f };
});
ok(prep.formes === 4 && prep.autre && !prep.bad && prep.vanille, 'préparations : un contenant par catégorie, bocal par défaut', JSON.stringify(prep)); ok(prep.l === prep.n && prep.n > 5 && prep.f, 'préparations : dessin dans la liste et sur la fiche', JSON.stringify(prep));

const r = await p.evaluate(() => {
  const R = id => S.recipes.find(x => x.id === id), neg = R('negroni'), clean = { ...neg, photo: '' };
  const evil = Verres.dessin({ g: 'constructor', c: okColor('"><script>'), k: '__proto__', r: '"><img src=x>', i: 'toString' });
  return { petits: drinkOf({ ...neg, steps: ['Servir sur des petits glaçons.'], ice: 'glacons' }).i, gros: drinkOf(neg).i, pilee: drinkOf(R('bramble')).i, mousse: drinkOf(R('clover-club')).m, creme: drinkOf(R('irish-coffee')).m, bulles: drinkOf(R('gin-tonic')).b, plat: drinkOf(R('daiquiri')),
    liste: visual(clean).includes('class="halo"'), fiche: visual(clean, true).includes('class="halo"'), evil: /<script|<img/.test(evil) || !evil.includes('M17 44'), seul: Verres.seul(drinkOf(neg), false, '').includes('var(') };
});
ok(r.petits === 'petits' && r.gros === 'glacons' && r.pilee === 'pilee', 'glace d\'après la recette', JSON.stringify(r)); ok(r.mousse === 1 && r.creme === 'creme' && r.bulles && !r.plat.m && !r.plat.b, 'mousse, crème et bulles d\'après les ingrédients', JSON.stringify(r));
ok(!r.liste && r.fiche, 'grand rond sur la fiche ouverte seulement'); ok(!r.evil, 'valeurs inconnues ou hostiles : verre par défaut, rien d\'injecté'); ok(!r.seul, 'image à partager : aucune couleur à résoudre par le CSS');

/* Cadrage : rien n'est coupé sur les bords. Chaque dessin est rendu en image, son tour doit rester vide. */
const cut = await p.evaluate(async () => {
  const keys = ['', 'wheel-grapefruit', 'wedge-lime', 'zest-lemon', ...GARNISH_OTHERS.map(x => x[0])], bad = [], cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true });
  await Promise.all(GLASS_TYPES.flatMap(g => keys.flatMap(k => [false, true].map(async f => {
    const s = Verres.dessin({ g, c: '#E25A73', k, r: k ? '' : 'sel', i: 'pilee' }, f), [, , w, h] = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(s).slice(1).map(Number);
    const W = Math.round(w), H = Math.round(h), i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(s.replace('<svg class="glass"', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"`).replaceAll('var(--gl)', '#fff').replaceAll('var(--gs)', '#fff')); await i.decode();
    cv.width = W; cv.height = H; x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, W, H).data, on = (a, b) => d[(b * W + a) * 4 + 3] > 90;
    let n = 0; for (let b = 0; b < H; b++) n += on(0, b) + on(W - 1, b); for (let a = 0; a < W; a++) n += on(a, 0); if (n) bad.push(`${g} ${k} ${f ? 'fiche' : 'liste'} (${n})`);
  }))));
  return bad;
});
ok(!cut.length, 'dessin entier dans son cadre, avec chaque garniture', cut.join(', '));

await p.evaluate(() => { S.recipes.find(x => x.id === 'negroni').photo = ''; openDetail('negroni'); }); await p.waitForSelector('.dhero .glass');
ok(await p.evaluate(() => { const a = document.querySelector('.dhero .glass').getBoundingClientRect(), b = document.querySelector('.dhero').getBoundingClientRect(); return a.height > 100 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }), 'fiche : dessin entier dans son cadre');
await p.evaluate(() => { closeSheetRaw(); openForm('negroni'); }); await p.waitForSelector('#photo-prev .glass');
const before = await p.evaluate(() => document.querySelector('#photo-prev').innerHTML.replace(/v\d+[globw]/g, ''));
await p.evaluate(() => document.querySelector('[data-act="pick-ice"][data-v="pilee"]').click());
ok(await p.evaluate(b => document.querySelector('#photo-prev').innerHTML.replace(/v\d+[globw]/g, '') !== b, before), 'formulaire : changer la glace change l\'aperçu');
ok(!errs.length, 'aucune erreur dans la page', errs);
console.log(`Verres : ${n - ko} vérifications OK, ${ko} échec(s).`); await b.close(); web.close(); process.exit(ko ? 1 : 0);
