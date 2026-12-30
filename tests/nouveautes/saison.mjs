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

async function open(opts, date, intro) {
  const c = await b.newContext({ serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', ...opts });
  if (!intro) await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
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

// ---------- le défi : quand il est proposé ----------
const q = await open({ ...phone, colorScheme: 'light' }, '2027-01-02T19:30:00+01:00', true);
const step = () => q.evaluate(() => IN.step), wake = () => q.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const reload = async d => { await q.clock.setFixedTime(new Date(d)); await q.waitForTimeout(700); await q.reload(); await q.waitForFunction(() => document.querySelector('#view').children.length > 0 && introState().opens); await q.waitForTimeout(200); if (CAT) await q.waitForFunction(() => CAT_STAMP); };
ok(await step() === 'hello', 'première ouverture : la présentation, pas le défi');
await reload('2027-01-02T19:40:00+01:00'); ok(await step() === 'hello', 'présentation pas finie : elle revient, toujours pas de défi');
await q.click('[data-act="intro-done"]'); ok(await step() === null, 'présentation passée : le défi attend');
await wake(); ok(await step() === null, 'retour dans l\'appli juste après la présentation : le défi attend encore');
await reload('2027-01-11T10:00:00+01:00'); ok(await step() === null, 'plus proposé le 11 janvier');
await reload('2026-12-31T10:00:00+01:00'); ok(await step() === null, 'pas proposé en décembre');
await wake(); await q.clock.setFixedTime(new Date('2027-01-01T09:00:00+01:00')); await wake(); ok(await step() === 'dry', 'appli restée ouverte au passage de l\'année : proposé au retour');
await reload('2027-01-03T19:30:00+01:00'); ok(await step() === 'dry', 'sans réponse : proposé à l\'ouverture suivante');
const dt = (await q.locator('#intro').innerText()).replace(/\s/g, ' ');
ok(/arrêt brutal/.test(dt) && /0 980 980 930/.test(dt), 'fenêtre : mise en garde');
ok(!/(?<!\p{L})(tu|ton|ta|tes|toi|vous|votre|vos)(?!\p{L})/iu.test(dt), 'fenêtre : texte impersonnel');
ok(/2013/.test(dt) && /cancers/.test(dt) && /10 verres par semaine/.test(dt) && await q.locator('#intro a[rel="noopener"]').count() === 3, 'fenêtre : pourquoi le défi existe, avec ses sources');
ok(await q.evaluate(() => { const i = document.querySelector('.intro-in'); return i.scrollWidth <= i.clientWidth; }), 'fenêtre : pas de débordement en largeur');
ok(await q.evaluate(() => document.querySelector('[data-act="dry-no"]').getBoundingClientRect().bottom <= innerHeight), 'fenêtre : les deux boutons visibles sans défiler sur un téléphone courant');
await q.setViewportSize({ width: 360, height: 640 }); await q.locator('[data-act="dry-no"]').scrollIntoViewIfNeeded(); ok(await q.locator('[data-act="dry-no"]').isVisible() && await q.evaluate(() => { const r = document.querySelector('[data-act="dry-no"]').getBoundingClientRect(); return r.bottom <= innerHeight; }), 'fenêtre : boutons accessibles en faisant défiler sur un petit téléphone');
await q.setViewportSize(phone.viewport); await q.evaluate(() => { document.querySelector('.intro-in').scrollTop = 0; });
await q.screenshot({ path: OUT + '/5-defi-telephone.png' });
await q.keyboard.press('Escape'); ok(await step() === null && await q.evaluate(() => S.dry.on === false), 'Échap : réponse « non »');
await reload('2027-01-04T19:30:00+01:00'); ok(await step() === null, 'refusé : plus redemandé');

// ---------- le défi : l'accueil ----------
// Bar complet, étoiles, vues, tendances, bouteille ouverte et liste perso : tout ce qui peut ramener de l'alcool sur l'accueil.
await q.evaluate(() => {
  S.owned = [...new Set(S.recipes.flatMap(r => r.ings.map(i => i.id)))];
  ['negroni', 'daiquiri', 'lime-rickey', 'shirley-temple'].forEach((id, i) => { S.ratings[id] = 5; S.views[id] = { n: 1, t: 1000 + i }; });
  S.fresh = { 'vermouth-rouge': { at: '2026-10-01' }, 'ananas': { at: '2026-12-20' } };
  TR.rows = ['liked', 'made'].flatMap(kind => S.recipes.slice(0, 40).concat(S.recipes.filter(isNA)).map((r, i) => ({ kind, rank: i, recipe_id: r.id, score: 4.5, accounts: 9 })));
  save(); render();
});
const scan = () => q.evaluate(() => {
  const v = document.querySelector('#view'), ids = [...v.querySelectorAll('[data-act="open"]')].map(x => x.dataset.id), alc = ids.filter(id => !isNA(S.recipes.find(r => r.id === id)));
  const colls = [...v.querySelectorAll('.coll-mini')].map(x => x.dataset.id), bad = colls.filter(id => !collRecipes(findColl(id)).every(isNA));
  return { n: ids.length, alc: alc.length, colls, bad, base: v.querySelectorAll('[data-act="go-base"]').length, rows: [...v.querySelectorAll('.hsec h2')].map(x => x.textContent),
    near: [...v.querySelectorAll('.hrow[data-row="Pour vous"] .hsub')].map(x => x.textContent), ings: [...v.querySelectorAll('[data-act="ing-info"]')].map(x => x.dataset.id), feat: !!v.querySelector('.moment'), note: (v.querySelector('.dry-note') || {}).textContent || '' };
});
const before = await scan();
ok(before.alc > 10 && before.bad.length > 5 && before.base > 0 && before.ings.includes('vermouth-rouge'), 'défi refusé : accueil habituel');
await q.click('.dry-note [data-act="dry-open"]'); ok(await step() === 'dry', '« Relever le défi » sous la rangée');
ok(await q.evaluate(() => { const n = document.querySelector('.dry-note'); return !!n.closest('.hsec').querySelector('.hrow') && !!document.querySelector('.dry-head svg'); }), 'état du défi dans la section de la rangée, verre dessiné dans la fenêtre');
await q.click('[data-act="dry-yes"]');
const on = await scan(); console.log('Accueil pendant le défi :', on.rows.join(' | '), '; collections :', on.colls.join(', '));
ok(on.feat && on.n > 30 && on.alc === 0, `aucune recette alcoolisée sur l'accueil (${on.n} cartes, ${on.alc})`);
ok(on.bad.length === 0 && on.colls.includes(ID), 'aucune collection avec de l\'alcool');
ok(on.colls.includes('sans-alcool-classiques'), '« Les classiques sans alcool » reste sur l\'accueil (Cinderella aux bitters sans alcool)');
ok(on.base === 0, '« Par alcool » retiré');
ok(!on.ings.includes('vermouth-rouge') && on.ings.includes('ananas'), 'anti-gaspi : le jus d\'ananas, pas le vermouth');
ok(!on.near.some(x => /Negroni|Daiquiri/i.test(x)), '« Pour vous » ne cite pas de cocktail alcoolisé');
ok(on.rows.includes('Les plus aimés') && on.rows.includes('Mieux notés') && on.rows.includes('Pour vous'), 'les rangées restent, filtrées');
for (const h of [3, 8, 12, 15, 19, 22]) {
  await q.clock.setFixedTime(new Date(`2027-01-06T${String(h).padStart(2, '0')}:10:00+01:00`)); await q.evaluate(() => render()); const x = await scan();
  ok(x.feat && x.alc === 0, `à ${h} h : cocktail du moment sans alcool`);
}
const feats = new Set();
for (let j = 5; j <= 14; j++) { await q.clock.setFixedTime(new Date(`2027-01-${String(j).padStart(2, '0')}T19:10:00+01:00`)); feats.add(await q.evaluate(() => { render(); return document.querySelector('#view .moment-v').dataset.id; })); }
ok(feats.size >= 5, `à l'heure de l'apéro, le cocktail du moment varie d'un soir à l'autre (${feats.size} en 10 soirs)`);
await q.evaluate(() => window.scrollTo(0, 0)); await q.screenshot({ path: OUT + '/6-accueil-defi.png' });
await q.locator('.dry-note').scrollIntoViewIfNeeded(); await q.screenshot({ path: OUT + '/7-note-defi.png' });

// ---------- le défi : le reste de l'appli, la fin ----------
await q.locator('[data-act="go-cat"][data-v="ok"]').click();
ok(await q.evaluate(() => UI.view === 'catalogue' && UI.f.alc === 'na'), '« Tout voir » : catalogue filtré sans alcool');
await q.evaluate(() => { navView('home'); }); await q.evaluate(() => { UI.f = F_DEFAULT(); navView('catalogue'); });
ok(await q.evaluate(() => [...document.querySelectorAll('#view [data-act="open"]')].some(x => !isNA(S.recipes.find(r => r.id === x.dataset.id)))), 'catalogue : toujours complet');
ok(await q.evaluate(() => !SYNC_KEYS.some(k => JSON.stringify(SYNC[k].get({ ...realS(), dry: { y: 2027, on: 'TEMOIN' } })).includes('TEMOIN'))), 'réponse jamais synchronisée');
await reload('2027-01-20T19:30:00+01:00'); await q.evaluate(() => navView('home')); { const x = await scan(); ok(x.n > 30 && x.alc === 0 && await step() === null, 'gardé après rechargement'); }
await q.clock.setFixedTime(new Date('2027-02-01T19:30:00+01:00')); await q.evaluate(() => tickClock());
const feb = await scan(); ok(feb.alc > 10 && feb.base > 0 && !feb.note, '1er février : accueil habituel, sans rien toucher');
await q.clock.setFixedTime(new Date('2027-01-21T19:30:00+01:00')); await q.evaluate(() => tickClock()); ok((await scan()).alc === 0, 'toujours en cours le 21 janvier');
await q.click('.dry-note [data-act="dry-no"]'); ok((await scan()).alc > 10, '« Arrêter le défi » : accueil habituel tout de suite');
await reload('2028-01-02T19:30:00+01:00'); ok(await step() === 'dry', 'proposé de nouveau l\'année suivante');
await q.click('[data-act="dry-no"]'); ok(await step() === null, '« Non merci »');

// Ordinateur, thème sombre.
await d.evaluate(() => { closeSheetRaw(); introOpen('dry', true); }); await d.waitForTimeout(300); await d.screenshot({ path: OUT + '/8-defi-ordinateur.png' });
ok(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
console.log(`\nCollections de saison : ${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await b.close(); web.close(); process.exit(fail ? 1 : 0);
