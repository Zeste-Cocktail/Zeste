// Collections de saison : « Janvier sans alcool » en haut de l'accueil du 1er au 31 janvier, dans Listes › Collections toute l'année.
// CATALOGUE=<dossier des tables en JSON> (facultatif) : même vérification avec un catalogue en ligne imité.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-saison'; fs.mkdirSync(OUT, { recursive: true });
const CAT = process.env.CATALOGUE;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png' };
const web = http.createServer((q, s) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(54351);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [], ID = 'janvier-sans-alcool', ROW = '#view .hrow[data-row="Janvier sans alcool"]';

async function open(opts, date) {
  const c = await b.newContext({ serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', ...opts });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  await c.route('https://*.supabase.co/**', r => {
    const tb = new URL(r.request().url()).pathname.split('/').pop(), f = CAT && path.join(CAT, tb + '.json');
    if (!f || !/\/rest\/v1\/(recipes|ingredients|collections|preps)$/.test(new URL(r.request().url()).pathname)) return r.abort();
    const rows = JSON.parse(fs.readFileSync(f));
    return r.fulfill({ json: /select=updated_at/.test(r.request().url()) ? [{ updated_at: 'test' }] : rows, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': `0-0/${rows.length}` } });
  });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(date));
  await p.goto('http://localhost:54351/'); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
  if (CAT) await p.waitForFunction(() => CAT_STAMP);
  return p;
}
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const p = await open({ ...phone, colorScheme: 'light' }, '2027-01-01T00:00:30+01:00');
const at = async d => { await p.clock.setFixedTime(new Date(d)); await p.evaluate(() => { navView('home'); render(); }); return p.locator(ROW).count(); };

// ---------- les dates ----------
ok(await at('2026-12-31T23:59:00+01:00') === 0, 'rien le 31 décembre à 23 h 59');
ok(await at('2027-01-01T00:00:30+01:00') === 1, 'présente dès le 1er janvier à minuit');
ok(await at('2027-01-31T23:59:00+01:00') === 1, 'présente jusqu\'au 31 janvier');
ok(await at('2027-02-01T00:00:30+01:00') === 0, 'retirée le 1er février');
ok(await at('2028-01-10T19:00:00+01:00') === 1, 'revient l\'année suivante');

// ---------- le contenu ----------
await at('2027-01-05T19:30:00+01:00');
const r = await p.evaluate(({ ID, ROW }) => {
  const c = COLLECTIONS.find(x => x.id === ID), ids = c.blocks.flatMap(x => x.ids || []), recs = collRecipes(c);
  const row = [...document.querySelectorAll(ROW + ' .hcard')].map(x => x.dataset.id), na = [...document.querySelectorAll('#view .hrow[data-row="Sans alcool"] .hcard')].map(x => x.dataset.id);
  const titles = [...document.querySelectorAll('#view .hsec h2')].map(x => x.textContent);
  return { n: ids.length, uniq: new Set(ids).size, known: recs.length, na: recs.every(isNA), row: row.length, dbl: na.filter(x => row.includes(x)).length, naRow: na.length, titles, wide: document.documentElement.scrollWidth <= innerWidth };
}, { ID, ROW });
ok(r.n === 18 && r.uniq === 18, `18 recettes, sans doublon (${r.n})`);
ok(CAT ? r.known === 18 : r.known >= 15, `recettes présentes au catalogue (${r.known})`);
ok(r.na, 'aucune recette avec un ingrédient alcoolisé');
ok(r.row === r.known, 'toutes sur l\'accueil');
ok(r.naRow > 0 && r.dbl === 0, 'rangée « Sans alcool » toujours là, sans recette en double');
ok(r.titles.indexOf('Janvier sans alcool') === 0, `première rangée de l'accueil (${r.titles.slice(0, 3)})`);
ok(r.wide, 'pas de débordement en largeur');
await p.locator(ROW).scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/1-accueil-telephone.png' });

// ---------- la collection ----------
await p.locator(`#view .hsec:has(${ROW.replace('#view ', '')}) .btn`).click(); await p.waitForSelector('.coll-page');
const txt = (await p.locator('.coll-page').innerText()).replace(/\s/g, ' ');
ok(/Dry January/.test(txt) && /en parler d’abord à un médecin/.test(txt) && /0 980 980 930/.test(txt), 'défi cité, mise en garde et numéro d\'aide');
const pers = (txt.match(/(?<!\p{L})(tu|ton|ta|tes|toi|vous|votre|vos)(?!\p{L})/giu) || []); ok(!pers.length, 'texte impersonnel ' + pers.join(' '));
await p.screenshot({ path: OUT + '/2-collection-telephone.png', fullPage: false });
ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'collection : pas de débordement');
await p.locator('.coll-page .rcard').first().click(); await p.waitForFunction(() => sheetState && sheetState.type === 'detail');
await p.goBack(); await p.waitForFunction(() => sheetState && sheetState.type === 'coll'); ok(true, 'retour de la fiche à la collection');
await p.goBack(); await p.waitForFunction(() => !sheetState);

// ---------- le reste de l'année, et sans la collection ----------
await p.clock.setFixedTime(new Date('2027-06-10T19:00:00+02:00'));
const first = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = renderCollTab(); return [...d.querySelectorAll('.coll-group')].find(g => g.querySelector('h2').textContent === 'Sans alcool').querySelector('.coll').dataset.id; });
ok(first === ID, 'en juin : toujours dans Listes › Collections, en tête de « Sans alcool »');
await p.clock.setFixedTime(new Date('2027-01-05T19:30:00+01:00'));
const gone = await p.evaluate(({ ID, ROW }) => { COLLECTIONS.splice(COLLECTIONS.findIndex(c => c.id === ID), 1); render(); return [document.querySelectorAll(ROW).length, document.querySelectorAll('#view .hrow[data-row="Sans alcool"] .hcard').length]; }, { ID, ROW });
ok(gone[0] === 0 && gone[1] > 0, 'collection absente du catalogue : pas de rangée, l\'accueil marche');

// ---------- ordinateur, thème sombre ----------
const d = await open({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' }, '2027-01-05T19:30:00+01:00');
await d.locator(ROW).scrollIntoViewIfNeeded(); await d.screenshot({ path: OUT + '/3-accueil-ordinateur.png' });
await d.evaluate(id => openCollection(id), ID); await d.waitForSelector('.coll-page'); await d.waitForTimeout(400); await d.screenshot({ path: OUT + '/4-collection-ordinateur.png' });
ok(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
console.log(`\nCollections de saison : ${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await b.close(); web.close(); process.exit(fail ? 1 : 0);
