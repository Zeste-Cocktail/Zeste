// Sécurité : une sauvegarde importée (ou la vitrine d'un hôte de party) contient du HTML à la place d'une valeur.
// Chaque champ est piégé à son tour, puis tous les écrans où il peut paraître sont dessinés : aucun élément ne doit naître du piège.
// Vérifie aussi que les vraies valeurs (photos prises sur l'appareil, notes à la demie, couleurs) passent toujours.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(s);
}).listen(54367);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
await c.route('https://**', r => r.abort());

/* Outils dans la page : état d'essai où chaque sorte de donnée existe, tournée des écrans, recherche du piège. */
const outils = () => {
  save = () => { }; flushSave = async () => { }; // rien n'est gardé : chaque essai repart de zéro
  history.back = history.go = () => { }; history.pushState = () => { }; // la tournée des écrans ne doit pas quitter la page
  const PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  window.PX = PX;
  window.TRAP = '"><i class="piege"></i>';
  window.essai = () => {
    const d = seed(), today = new Date().toISOString().slice(0, 10);
    // Quelques recettes suffisent (la tournée est refaite des centaines de fois) ; l'essai est toujours en tête.
    d.catStamp = catKey(); d.recipes = d.recipes.filter(r => ['negroni', 'daiquiri', 'mojito'].includes(r.id)); d.preps = d.preps.slice(0, 2);
    d.recipes.unshift({
      id: 'essai', name: 'Essai', subtitle: 'Sous-titre', origin: 'Original', by: 'other', author: 'Auteur', source: 'Livre', url: 'https://exemple.fr/', method: 'Shaker', glass: 'Coupe',
      garn: 'wheel-lime', garnish: 'Rondelle', rim: 'sel', color: '#AA3355', photo: PX, photoPx: .2, photoPy: .1, photoCredit: { by: 'Photographe', lic: 'CC BY 4.0', url: 'https://exemple.fr/p' },
      flavor: { su: 2, ac: 3, am: 1, as: 0, fo: 3 }, tags: ['Frais'], ings: [{ id: 'gin', qty: 50, unit: 'ml', tip: 'Conseil', alts: ['vodka', { id: 'rhum-blanc', qty: 40, unit: 'ml' }] }, { id: 'perso', qty: 3, qty2: 6, unit: 'trait', opt: true }],
      steps: ['Shaker 10 secondes.'], note: 'Remarque', batch: { ml: 1000 }, ice: 'peu', easy: true, parent: 'negroni', created: 5
    });
    d.ings.perso = { name: 'Perso', cat: 'Perso', fam: 'Mes ingrédients', sub: '', abv: 12, custom: true };
    d.preps.unshift({ id: 'p-essai', name: 'Sirop essai', kind: 'Autres', color: '#AA3355', makes: 'perso', batch: { ml: 500 }, ings: [{ id: 'gin', qty: 50, unit: 'ml', tip: 'T' }], steps: ['Chauffer 5 minutes.'], keep: '2 semaines', keepDays: 14, note: 'N', source: 'S' });
    d.collections.push({ id: 'c-essai', name: 'Collection', curator: 'Moi', role: 'Bar', intro: 'Intro', sub: 'Sous', blocks: [{ title: 'Bloc', text: 'Texte', cols: 2, ids: ['essai', 'negroni'] }] });
    d.owned = ['gin', 'campari', 'vermouth-rouge', 'perso']; d.lists[0].items = ['essai', 'negroni']; d.lists.push({ id: 'l-essai', name: 'Ma liste', fixed: false, from: 'c-essai', items: ['essai'] });
    d.ratings = { essai: 4.5, negroni: 5 }; d.notes = { essai: { text: 'Bon', pub: true, at: 1 } };
    d.shop = { recs: [{ id: 'essai', amt: 1000 }, { id: 'negroni', amt: 2 }] };
    d.glasses = [{ id: 'g-1', type: 'Coupe', name: 'Coupe fine', ml: 180, def: true }, { id: 'g-2', type: VESSEL, name: 'Bol', ml: 1500, def: true }]; d.glassPick = { essai: 'g-1' };
    d.fresh = { 'vermouth-rouge': { at: today }, perso: { at: today } }; d.views = { essai: { n: 3, at: 5 } };
    d.carnet = { abcd1: { r: 'essai', t: Date.now(), n: 2, nm: 'Essai' }, abcd2: { r: 'partie', t: Date.now(), n: 1, nm: 'Partie' } };
    return d;
  };
  window.feuilles = (o, pre = []) => o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => feuilles(v, [...pre, k])) : [pre];
  window.poser = (o, ch, v) => { ch.slice(0, -1).reduce((x, k) => x[k], o)[ch[ch.length - 1]] = v; };
  /* Dessine tous les écrans ; un écran qui refuse une valeur absurde n'est pas l'objet du test. Rend le premier écran piégé. */
  window.tournee = (rid = 'essai') => {
    const essais = {
      ...Object.fromEntries(['home', 'catalogue', 'shop', 'data'].map(v => [v, () => { UI.view = v; render(); }])),
      ...Object.fromEntries(['ings', 'preps', 'glasses'].map(t => ['bar ' + t, () => { UI.view = 'bar'; UI.barTab = t; FAM_IDS.forEach(f => UI.open.add(f)); render(); }])),
      ...Object.fromEntries(['mine', 'coll', 'carnet'].map(t => ['listes ' + t, () => { UI.view = 'lists'; UI.listTab = t; render(); }])),
      fiche: () => openDetail(rid), negroni: () => openDetail('negroni'), formulaire: () => openForm(rid), aperçu: () => updatePrev(), variante: () => openForm(null, rid),
      ingrédient: () => openIngInfo('perso'), gin: () => openIngInfo('gin'), préparation: () => openPrep('p-essai'), 'formulaire préparation': () => openPrepForm('p-essai'),
      collection: () => openCollection('c-essai'), 'éditeur de collection': () => openCollEditor('c-essai'), 'mode préparation': () => openMake('r', rid), 'mode préparation maison': () => openMake('p', 'p-essai'),
      'choix du verre': () => openFit(S.recipes.find(r => r.id === rid), true)
    };
    for (const [n, f] of Object.entries(essais)) {
      try { f(); } catch (e) { }
      if (document.querySelector('.piege')) { document.querySelectorAll('.piege').forEach(x => x.remove()); return n; }
      try { closeSheet(); } catch (e) { }
    }
    return '';
  };
};
// Quatre pages en parallèle : les champs sont répartis entre elles.
const N = 4;
const pages = await Promise.all(Array.from({ length: N }, async () => {
  const x = await c.newPage(); await x.goto('http://localhost:54367/'); await x.waitForFunction(() => document.querySelector('#view').children.length > 0);
  await x.evaluate(outils); return x;
}));
const p = pages[0];
const partout = async f => { const l = await Promise.all(pages.map((x, i) => x.evaluate(f, [i, N]))); return { n: l.reduce((s, x) => s + x.n, 0), out: l.flatMap(x => x.out) }; };

/* Les écrans se dessinent bien avec les données saines (sinon la suite ne prouverait rien). */
const sain = await p.evaluate(() => {
  S = upgrade(essai()); const r = S.recipes.find(x => x.id === 'essai'); openDetail('essai'); const h = document.querySelector('#sheet').innerHTML;
  return { photo: r.photo === PX && h.includes(PX), note: S.ratings.essai, étoiles: h.includes('4,5/5'), couleur: okColor(r.color), piege: tournee() };
});
ok(sain.photo && sain.note === 4.5 && sain.étoiles && sain.couleur === '#AA3355' && !sain.piege, 'données saines affichées telles quelles ' + JSON.stringify(sain));

// ---------- 1. Sauvegarde importée : chaque champ piégé à son tour ----------
const importe = await partout(async ([part, N]) => {
  const base = essai(), out = [], garder = new Set(['v', 'dataVersion', 'recipes', 'ings', 'preps']);
  const chemins = [...feuilles(base).filter(c => !garder.has(c[0])),
    ...feuilles(base.recipes[0]).map(c => ['recipes', 0, ...c]), ...feuilles(base.preps[0]).map(c => ['preps', 0, ...c]),
    ...feuilles(base.ings.perso).map(c => ['ings', 'perso', ...c])].filter((c, i) => c.length && i % N === part);
  let n = 0;
  for (const c of chemins) for (const v of [TRAP, 'data:image/png;base64,' + TRAP, [TRAP], { ml: TRAP, id: TRAP }]) {
    if (typeof v === 'string' && v.startsWith('data:') && !c.includes('photo')) continue;
    const d = essai(); poser(d, c, v); n++;
    try { S = upgrade(d); } catch (e) { S = upgrade(essai()); continue; }
    const id = c[0] === 'recipes' && c[2] === 'id' ? S.recipes[0].id : 'essai', w = tournee(id); if (w) out.push(c.join('.') + ' (' + JSON.stringify(v).slice(0, 24) + ') → ' + w);
    if (n % 20 === 0) await new Promise(r => setTimeout(r));
  }
  return { n, out };
});
ok(importe.n > 100, `assez de champs essayés (${importe.n})`);
ok(!importe.out.length, `sauvegarde : ${importe.out.length} champ(s) deviennent du HTML\n  ` + importe.out.join('\n  '));

// ---------- 2. Party : la vitrine d'un hôte malveillant, vue par un invité ----------
const party = await partout(async ([part, N]) => {
  const d = essai(); d.recipes[0].photo = 'https://wrmmhvtteqqrawtqviaq.supabase.co/storage/v1/object/public/photos/essai.jpg';
  const pv = { ...PV_DEF, notes: 'public' }, parts = () => clone(partyParts(d, pv)), out = [];
  const chemins = feuilles(parts()).filter((c, i) => i % N === part); let n = 0;
  for (const c of chemins) for (const v of [TRAP, 'data:image/png;base64,' + TRAP]) {
    if (v.startsWith('data:') && !c.includes('photo')) continue;
    const P = parts(); poser(P, c, v); n++;
    const my = upgrade(seed());
    try { S = lensBuild(my, { host: 'Hôte', parts: P }).S; } catch (e) { continue; }
    const w = tournee('h:essai'); if (w) out.push(c.join('.') + ' → ' + w);
  }
  S = upgrade(seed()); return { n, out };
});
ok(party.n > 40, `assez de champs de vitrine essayés (${party.n})`);
ok(!party.out.length, `vitrine de party : ${party.out.length} champ(s) deviennent du HTML\n  ` + party.out.join('\n  '));

// ---------- 3. Photos acceptées et refusées ----------
const photos = await p.evaluate(() => ({
  oui: [PX, 'data:image/jpeg;base64,/9j/4AAQ', 'photos/negroni.jpg'].filter(x => okPhoto(x) !== x),
  non: ['data:image/png;base64,AAAA" onerror="x', 'data:image/png,<svg>', 'data:text/html;base64,AAAA', 'javascript:alert(1)', 'data:image/', ['data:image/png;base64,AAAA'], null].filter(x => okPhoto(x) !== '')
}));
ok(!photos.oui.length, 'photos valables acceptées'); ok(!photos.non.length, 'adresses douteuses refusées ' + JSON.stringify(photos.non));

await browser.close(); web.close();
console.log(`Champs piégés : ${pass} réussis, ${fail} échec(s).`); process.exit(fail ? 1 : 0);
