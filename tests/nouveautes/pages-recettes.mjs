// Pages de recettes (scripts/pages/) et liens partagés, sur le site construit, servi comme GitHub Pages à l'adresse https://zeste-cocktail.fr
// (nom de domaine redirigé vers ce test, certificat provisoire) : contenu des pages, service worker, 404, anciens liens, fiche image.
// SITE=<dossier> : site déjà construit ; sinon scripts/construire-site.sh est lancé (réseau npm nécessaire). Rien n'est lu en ligne ensuite.
import https from 'node:https'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zeste-pages-'));
const SITE = process.env.SITE ? path.resolve(process.env.SITE) : path.join(TMP, 'site');
if (!process.env.SITE) execFileSync(path.join(ROOT, 'scripts/construire-site.sh'), [SITE], { stdio: 'inherit' });
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=zeste-cocktail.fr', '-keyout', TMP + '/k.pem', '-out', TMP + '/c.pem'], { stdio: 'ignore' });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), lire = p => fs.readFileSync(path.join(SITE, p), 'utf8');

// ---------- Fichiers ----------
const ids = fs.readdirSync(path.join(SITE, 'recette')), pages = new Map(ids.map(id => [id, lire(`recette/${id}/index.html`)]));
const dec = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k]);
const un = (h, re) => dec((re.exec(h) || [])[1] || ''), lds = h => [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1]));
ok(ids.length >= 200, `au moins 200 pages (${ids.length})`);
// Icône dans les résultats de Google : PNG de plus de 48 px déclaré sur l'accueil et les pages (le SVG n'y est pas pris en charge).
ok([lire('index.html'), lire('recettes/index.html'), pages.get('negroni')].every(h => /<link rel="icon" href="\/?icons\/icon-192\.png" sizes="192x192"/.test(h)) && fs.existsSync(path.join(SITE, 'icons/icon-192.png')) && fs.existsSync(path.join(SITE, 'favicon.ico')), 'icône PNG de 192 px et favicon.ico');
const acc = lds(lire('index.html'))[0]; ok(acc['@type'] === 'WebSite' && acc.publisher.logo.endsWith('/icons/icon-512.png'), "logo dans les données de l'accueil");
const titres = new Set(), descs = new Set(), soucis = [];
const existe = u => { const p = path.join(SITE, u.replace(/[?#].*$/, '')); return fs.existsSync(p) && (!fs.statSync(p).isDirectory() || fs.existsSync(path.join(p, 'index.html'))); };
for (const [id, h] of [...pages, ['/recettes/', lire('recettes/index.html')]]) {
  const t = un(h, /<title>(.*?)<\/title>/), d = un(h, /<meta name="description" content="(.*?)">/), adr = id[0] === '/' ? id : `/recette/${id}/`;
  if (titres.has(t)) soucis.push(`${id} : titre en double (${t})`); titres.add(t);
  if (descs.has(d)) soucis.push(`${id} : description en double (${d})`); descs.add(d);
  if (d.length < 40 || d.length > 160) soucis.push(`${id} : description de ${d.length} caractères`);
  if (un(h, /<link rel="canonical" href="(.*?)">/) !== 'https://zeste-cocktail.fr' + adr) soucis.push(`${id} : adresse canonique`);
  if (/undefined|NaN|\[object|null/.test(h.slice(h.indexOf('<body')))) soucis.push(`${id} : valeur vide affichée`);
  if ((h.slice(h.indexOf('<body')).match(/<h1/g) || []).length !== 1) soucis.push(`${id} : un seul titre h1`);
  for (const [, u] of h.matchAll(/(?:href|src)="(\/[^"]*)"/g)) if (!existe(u)) soucis.push(`${id} : lien mort ${u}`);
  const og = un(h, /<meta property="og:image" content="https:\/\/zeste-cocktail\.fr(.*?)">/); if (!og || !existe(og)) soucis.push(`${id} : image d'aperçu absente`);
  let l; try { l = lds(h); } catch (e) { soucis.push(`${id} : JSON-LD illisible`); continue; }
  if (id[0] !== '/') {
    const r = l[0];
    if (r['@type'] !== 'Recipe' || !r.name || !r.image.length || !r.recipeIngredient.length || r.recipeIngredient.some(x => !x.trim())) soucis.push(`${id} : données Recipe incomplètes`);
    // Une note dans les données pour Google est toujours celle de la page, avec 5 notes au moins.
    const a = r.aggregateRating; if (r.review || !a !== !/class="avg"/.test(h) || (a && (a.ratingCount < 5 || !h.replace(/&nbsp;|\u00a0/g, ' ').includes(`<b>${String(a.ratingValue).replace('.', ',')}</b>`) || !h.replace(/&nbsp;|\u00a0/g, ' ').includes(`${a.ratingCount} notes`)))) soucis.push(`${id} : note absente de la page ou inventée`);
  }
}
ok(!soucis.length, `${soucis.length} souci(s) dans les pages :\n  ${soucis.slice(0, 15).join('\n  ')}`);
const plan = [...lire('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
ok(plan.length === ids.length + 2 && ids.every(id => plan.includes(`https://zeste-cocktail.fr/recette/${id}/`)), `plan du site complet (${plan.length})`);
ok(/Sitemap: https:\/\/zeste-cocktail\.fr\/sitemap\.xml/.test(lire('robots.txt')) && !/Disallow: \/\S*/.test(lire('robots.txt')), 'robots.txt : tout est ouvert, plan indiqué');

// ---------- Serveur (comme GitHub Pages) ----------
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const PORT = 54371, web = https.createServer({ key: fs.readFileSync(TMP + '/k.pem'), cert: fs.readFileSync(TMP + '/c.pem') }, (q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'https://x').pathname); let f = path.join(SITE, u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!u.endsWith('/')) { s.writeHead(301, { Location: u + '/' }); s.end(); return; } f = path.join(f, 'index.html'); }
  const la = f.startsWith(SITE) && fs.existsSync(f); if (!la) f = path.join(SITE, '404.html');
  s.writeHead(la ? 200 : 404, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(PORT);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--no-proxy-server', '--ignore-certificate-errors', `--host-resolver-rules=MAP zeste-cocktail.fr:443 127.0.0.1:${PORT}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`] });
const S = 'https://zeste-cocktail.fr/';
async function ctx(opt) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', ignoreHTTPSErrors: true, ...opt });
  if (!opt || opt.javaScriptEnabled !== false) await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  return c;
}
const ouverte = p => p.waitForFunction(() => typeof sheetState !== 'undefined' && sheetState && sheetState.type === 'detail', null, { timeout: 8000 }).then(() => p.evaluate(() => sheetState.id)).catch(() => null);

// ---------- Première visite, sans l'appli ----------
{
  const c = await ctx({ javaScriptEnabled: false }), p = await c.newPage(); await p.goto(S + 'recette/bramble');
  const t = (await p.textContent('main')).replace(/\s/g, ' ');
  ok(p.url() === S + 'recette/bramble/' && /50 mL.*Gin/.test(t) && /glace pilée/.test(t), 'page lisible sans JavaScript, même sans la barre finale');
  await c.close();
}
{
  const c = await ctx(), p = await c.newPage(), err = []; p.on('pageerror', e => err.push(e.message));
  for (const w of [320, 390, 768, 1280]) for (const u of ['recette/bramble/', 'recette/sangria/', 'recettes/']) {
    await p.setViewportSize({ width: w, height: 800 }); await p.goto(S + u);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${u} sans débordement à ${w} px`);
  }
  // Mesure d'audience : nom général, jamais la recette ; rien si le refus est posé dans l'appli.
  const vues = await c.newPage(); await vues.addInitScript(() => { window.vu = []; window.umami = { track: f => vu.push(f({})) }; });
  await vues.goto(S + 'recette/bramble/'); await wait(100); const v = await vues.evaluate(() => JSON.stringify(vu));
  ok(/"url":"\/page\/recette"/.test(v) && !/bramble/i.test(v), `audience sous un nom général (${v})`);
  await vues.evaluate(() => localStorage.setItem('umami.disabled', '1')); await vues.reload(); await wait(100);
  ok(await vues.evaluate(() => vu.length) === 0, 'refus de la mesure respecté'); await vues.evaluate(() => localStorage.removeItem('umami.disabled')); await vues.close();
  await p.goto(S + 'recette/bramble/'); await p.click('.app a.btn'); ok(await ouverte(p) === 'bramble', '« Ouvrir cette recette dans Zeste » ouvre la fiche');
  ok(!err.length, 'aucune erreur : ' + err.join(' ; ')); await c.close();
}

// ---------- Avis publics, lus dans la base à l'ouverture ----------
{
  const avis = async (rows, total) => {
    const c = await ctx(), p = await c.newPage(), err = []; let url = ''; p.on('pageerror', e => err.push(e.message));
    await p.route('https://*.supabase.co/**', r => { url = r.request().url(); return rows ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': `0-${rows.length - 1}/${total}`, 'content-type': 'application/json' }, body: JSON.stringify(rows) }) : r.abort(); });
    await p.goto(S + 'recette/bramble/'); await wait(250);
    const o = await p.evaluate(() => { const s = document.querySelector('#avis'); return { vu: s.offsetHeight > 0, t: s.textContent.replace(/\s+/g, ' '), n: s.querySelectorAll('article').length, html: s.querySelectorAll('img, article b b').length, large: document.documentElement.scrollWidth > innerWidth }; });
    if (rows && rows.length && process.env.OUT) await p.locator('#avis').screenshot({ path: path.join(process.env.OUT, 'page-avis.png') });
    await c.close(); return { ...o, url, err };
  };
  const a = (body, stars, n) => ({ author_name: n, stars, body, published_at: '2027-01-02T10:00:00Z' });
  let o = await avis([a('Très frais, la mûre change tout.', 4.5, 'Camille'), a('<img src=x onerror=alert(1)> ' + 'x'.repeat(200), 3, 'Ancien membre')], 8);
  ok(o.vu && o.n === 2 && /Camille 4,5 ★ 2 janvier 2027/.test(o.t) && /Lire les 8 avis dans l'appli/.test(o.t) && /recipe_id=eq\.bramble/.test(o.url), `avis de la page (${o.t.slice(0, 120)})`);
  ok(!o.html && !o.large && !o.err.length, 'texte d\'un avis sans effet sur la page, sans débordement');
  o = await avis([a('Très frais, la mûre change tout.', 5, 'Camille')], 1); ok(/Signaler un avis/.test(o.t), 'un seul avis : signaler');
  o = await avis([], 0); ok(!o.vu && !o.err.length, 'aucun avis : rien sur la page'); o = await avis(null); ok(!o.vu && !o.err.length, 'base injoignable : rien sur la page');
}

// ---------- Recettes sans page, adresses inconnues ----------
{
  const c = await ctx(), p = await c.newPage();
  await p.goto(S + 'recette/cm-zzzzz99999/').catch(() => { }); await p.waitForURL(u => u.pathname === '/', { timeout: 8000 }).catch(() => { });
  ok(new URL(p.url()).pathname === '/' && await p.waitForFunction(() => /Lien non reconnu/.test((document.querySelector('#toast') || {}).textContent || ''), null, { timeout: 8000 }).then(() => true, () => false), "recette sans page : l'appli prend le relais");
  await c.close(); const d = await ctx(), q = await d.newPage(); const r = await q.goto(S + 'nimporte/quoi');
  ok(r.status() === 404 && /Page introuvable/.test(await q.textContent('h1')) && await q.locator('a[href="/recettes/"]').count() === 1, 'adresse inconnue : page 404 avec des liens'); await d.close();
}

// ---------- Créations publiées par les membres (community_recipes.json de CATALOGUE : la première est piégée et signée) ----------
const cms = ids.filter(i => i.startsWith('cm-'));
if (cms.length) {
  const id = cms[0], h = pages.get(id), nom = JSON.parse(fs.readFileSync(path.join(process.env.CATALOGUE, 'community_recipes.json'))).find(x => x.id === id).author_name;
  ok(/Créations des membres/.test(lire('recettes/index.html')) && plan.some(u => u.includes(id)), 'créations des membres dans la liste et le plan');
  ok(!h.slice(0, h.indexOf('<body')).includes(nom), 'nom affiché absent du titre, de la description et des données schema.org');
  const ouvre = async (rep, code = 200) => {
    const c = await ctx(), p = await c.newPage(); p.piege = false; p.on('dialog', d => { p.piege = true; d.dismiss(); }); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.route('https://*.supabase.co/**', r => rep === null ? r.abort() : r.fulfill({ status: code, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(rep) }));
    await p.goto(S + `recette/${id}/`); await wait(250);
    const o = await p.evaluate(() => ({ h1: document.querySelector('h1').textContent, qui: [...document.querySelectorAll('.qui')].map(x => x.textContent).join('|'), noindex: !!document.querySelector('meta[name=robots][content=noindex]'), ld: document.querySelectorAll('script[type="application/ld+json"]').length, img: document.querySelectorAll('main img[src="x"], main script, main iframe').length }));
    await c.close(); return { ...o, piege: p.piege, err };
  };
  let o = await ouvre([{ author_name: nom }]); ok(o.qui.includes('Création de ' + nom) && !o.noindex && !o.piege && !o.img && !o.err.length, `création publiée, champs piégés sans effet (${JSON.stringify(o)})`);
  o = await ouvre([]); ok(o.h1 === 'Recette retirée' && o.noindex && !o.ld, 'création retirée : la page le dit aussitôt et sort des moteurs');
  o = await ouvre([{ author_name: 'Autre Nom' }]); ok(o.qui.includes('Création de Autre Nom') && !o.qui.includes(nom), `nouveau nom affiché aussitôt (${o.qui})`);
  o = await ouvre([{ author_name: null }]); ok(/Création d'un ancien membre/.test(o.qui) && !o.qui.includes(nom), `compte supprimé : plus de nom (${o.qui})`);
  o = await ouvre(null); ok(o.qui.includes(nom) && !o.noindex, 'base injoignable : la page reste');
  o = await ouvre({ message: 'erreur' }, 500); ok(o.qui.includes(nom) && !o.noindex, 'erreur de la base : la page reste');
}

// ---------- Avec l'appli (service worker), liens anciens et nouveaux, hors ligne ----------
const c = await ctx(), p = await c.newPage(), err = []; p.on('pageerror', e => err.push(e.message));
await p.goto(S + '#/recette/bramble'); ok(await ouverte(p) === 'bramble', 'ancien lien « #/recette/… » : fiche ouverte');
await p.waitForFunction(async () => { const r = await navigator.serviceWorker.ready; return r.active && r.active.state === 'activated'; });
await p.waitForFunction(() => !!navigator.serviceWorker.controller); await wait(500);
await p.goto(S + 'recette/daiquiri/'); ok(await ouverte(p) === 'daiquiri' && new URL(p.url()).pathname === '/', "avec l'appli, un lien de recette ouvre la fiche dans l'appli");
await p.goto(S + 'recettes/'); ok(/Recettes de cocktails/.test(await p.textContent('h1')), "la liste s'ouvre comme une page");
ok(await p.evaluate(async () => { for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (/\/recettes?\//.test(new URL(r.url).pathname)) return false; return true; }), 'aucune page de recette mise en cache');
await p.goto(S); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);

// Les quantités, noms et étapes des pages sont ceux des fiches (même catalogue des deux côtés : celui de data.js, ou les fichiers de CATALOGUE).
if (process.env.CATALOGUE) await p.evaluate(j => { const c = JSON.parse(j); CM.rows = c.membres; CM.stamp = 'test'; applyCatalog({ stamp: 'test', ...c }); S = seed(); render(); }, JSON.stringify({ ...Object.fromEntries(['recipes', 'ingredients', 'collections', 'preps'].map(t => [t, JSON.parse(fs.readFileSync(path.join(process.env.CATALOGUE, t + '.json')))])), membres: cms.length ? JSON.parse(fs.readFileSync(path.join(process.env.CATALOGUE, 'community_recipes.json'))) : [] }));
const cmp = await p.evaluate(async ids => {
  const net = s => s.replace(/\s+/g, ' ').trim(), diff = []; let n = 0;
  for (const id of ids) {
    const r = S.recipes.find(x => x.id === id); if (!r) { diff.push(id + ' : absente de l\'appli'); continue; }
    openDetail(id); const sh = document.querySelector('#sheet');
    const a = [...sh.querySelectorAll('.ings li')].map(li => net(li.querySelector('.q').textContent) + '|' + net(li.querySelector('.ing-link').textContent)), et = [...sh.querySelectorAll('.steps li')].map(x => net(x.textContent));
    const d = new DOMParser().parseFromString(await (await fetch('/recette/' + id + '/')).text(), 'text/html');
    const b = [...d.querySelectorAll('.ings li')].map(li => net(li.querySelector('.q').textContent) + '|' + net(li.querySelector('.nm').firstChild.textContent)), eb = [...d.querySelectorAll('.steps li')].map(x => net(x.textContent));
    if (a.join('\n') !== b.join('\n')) diff.push(`${id} : ${a.find((x, i) => x !== b[i])} ≠ ${b.find((x, i) => x !== a[i])}`); else if (et.join('\n') !== eb.join('\n')) diff.push(id + ' : étapes'); else n++;
  }
  closeSheetRaw(); return { n, diff };
}, ids);
if (process.env.CATALOGUE) ok(!cmp.diff.length, `${cmp.diff.length} page(s) différente(s) de la fiche : ${cmp.diff.slice(0, 6).join(' ; ')}`);
else console.log(`(sans CATALOGUE, comparaison indicative : ${cmp.n} pages identiques à la fiche de data.js)`);

// ---------- Partage ----------
const l = await p.evaluate(async () => {
  const br = S.recipes.find(x => x.id === 'bramble'), perso = { ...br, id: 'perso1', src: 'user' }, cm = { ...br, id: 'cm-abcde12345', community: true }; BUILTIN.set(cm.id, cm);
  const textes = [], f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { textes.push(t); return f.apply(this, arguments); };
  const pied = async r => { textes.length = 0; await drawCard(r); return textes.filter(t => /zeste-cocktail\.fr/.test(t)).join('|'); };
  const long = S.recipes.slice().sort((a, b) => b.id.length - a.id.length)[0], o = { br: shareLink(br), cm: shareLink(cm), perso: isShared(perso), pbr: await pied(br), pperso: await pied(perso), pcm: await pied(cm), long: long.id, plong: await pied(long) };
  CanvasRenderingContext2D.prototype.fillText = f; BUILTIN.delete(cm.id);
  return { ...o, party: typeof partyLink === 'function' ? partyLink('abc') : '' };
});
ok(l.br === S + 'recette/bramble/', `lien partagé vers la page de la recette (${l.br})`);
ok(l.cm === S + 'recette/cm-abcde12345/', `création d'un membre : lien vers sa page (${l.cm})`);
ok(l.perso === false, 'recette personnelle : pas de lien');
ok(l.pbr === 'zeste-cocktail.fr/recette/bramble', `fiche image : adresse de la recette (${l.pbr})`);
ok(l.pperso === 'zeste-cocktail.fr' && l.pcm === 'zeste-cocktail.fr/recette/cm-abcde12345', `fiche image d'une création : adresse du site, ou de sa page si elle est publiée (${l.pperso}, ${l.pcm})`);
ok(l.plong === 'zeste-cocktail.fr/recette/' + l.long || l.plong === 'zeste-cocktail.fr', `fiche image : adresse jamais coupée (${l.plong})`);
ok(l.party.startsWith(S + '#/party/'), `lien de party inchangé (${l.party})`);

// ---------- Hors ligne ----------
await new Promise(r => { web.close(r); web.closeAllConnections(); });
await p.goto(S + 'recette/bramble/'); ok(await ouverte(p) === 'bramble', 'hors ligne, un lien de recette ouvre la fiche');
await p.goto(S + 'recettes/'); await wait(300); ok(new URL(p.url()).pathname === '/' && await p.evaluate(() => document.querySelector('#view').children.length > 0), "hors ligne, la liste renvoie vers l'appli");
ok(!err.length, 'aucune erreur : ' + err.join(' ; '));
await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${pass} réussis, ${fail} échec(s)`); process.exit(fail ? 1 : 0);
