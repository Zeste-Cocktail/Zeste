// Avis publics en situation : l'appli (servie en local) dans de vrais navigateurs, branchée sur le Postgres et le PostgREST de tests/party
// (voir e2e.sh). Camille écrit un avis, Max le relit, un visiteur sans compte le lit, d'autres le signalent, Ada (admin) supprime un compte.
// Supabase Storage est imité pour la suppression des photos, avec les règles de storage.objects. Captures dans $OUT, préfixe avis-.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const API = process.env.API || 'http://localhost:54330', OUT = process.env.OUT || '/tmp/zeste-e2e', WEB_PORT = +(process.env.WEB_PORT || 54331) + 4;
const SECRET = 'zeste-test-secret-zeste-test-secret-0123456789', SBURL = 'https://wrmmhvtteqqrawtqviaq.supabase.co';
fs.mkdirSync(OUT, { recursive: true });
const psql = q => execFileSync('sh', ['-c', `${process.env.PSQL} -Atq -v ON_ERROR_STOP=1 -c "$Q"`], { env: { ...process.env, Q: q }, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub, more) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400, ...more }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const subOf = auth => { try { return JSON.parse(Buffer.from((auth || '').slice(7).split('.')[1], 'base64url').toString()).sub; } catch (e) { return null; } };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
}).listen(WEB_PORT);
const APP = `http://localhost:${WEB_PORT}/`, R = 'amaretto-sour';

psql(`delete from auth.users where email like '%@avis-e2e'; delete from public.reviews; delete from public.review_requests`);
psql(`insert into public.recipes (id, name) values ('${R}', 'Amaretto Sour'), ('margarita', 'Margarita') on conflict do nothing`);
const user = (e, name) => { const id = psql(`insert into auth.users (email) values ('${e}@avis-e2e') returning id`).split('\n')[0]; if (name) psql(`update public.profiles set public_name = '${name}' where id = '${id}'`); return id; };
const CAM = user('camille'), MAX = user('max', 'Max'), ADA = user('ada', 'Ada'), BOB = user('bob', 'Bob'), R1 = user('r1', 'Ode'), R2 = user('r2', 'Yanis R.');
psql(`insert into public.moderators (user_id) values ('${MAX}'); insert into public.admins (user_id) values ('${ADA}')`);
const as = (id, f, args) => fetch(`${API}/rpc/${f}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt(id) }, body: JSON.stringify(args) }).then(r => r.json());
const asUser = (sub, q) => { try { psql(`begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${sub}","role":"authenticated"}', true); ${q}; commit;`); return true; } catch (e) { return false; } };

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, DESKTOP = { viewport: { width: 1360, height: 900 } };
async function page(name, opt, noAvis) {
  const c = await browser.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  const p = await c.newPage(); p.label = name; p.errors = []; p.calls = [];
  await c.route(SBURL + '/**', async route => {
    const r = route.request(), u = new URL(r.url()), cors = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
    if (u.pathname === '/storage/v1/object/user-photos' && r.method() === 'DELETE') {
      const sub = subOf(r.headers().authorization), gone = [];
      for (const n of JSON.parse(r.postData()).prefixes) { asUser(sub, `delete from storage.objects where bucket_id = 'user-photos' and name = '${n}'`); if (psql(`select count(*) from storage.objects where name = '${n}'`) === '0') gone.push({ name: n }); }
      return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(gone) });
    }
    if (u.pathname === '/auth/v1/otp') return route.fulfill({ status: 200, headers: cors, body: '{}' });
    if (u.pathname === '/auth/v1/verify') return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ access_token: jwt(p.uid, { amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] }), user: { id: p.uid } }) });
    if (!u.pathname.startsWith('/rest/v1/')) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    p.calls.push(u.pathname.slice(9) + u.search);
    if (noAvis && /review/.test(u.pathname)) return route.fulfill({ status: 404, headers: cors, body: '{"message":"relation does not exist"}' });
    const h = { ...r.headers() }; delete h.host;
    try {
      const res = await fetch(API + u.pathname.slice(8) + u.search, { method: r.method(), headers: h, body: ['GET', 'HEAD'].includes(r.method()) ? undefined : r.postDataBuffer() });
      const cr = res.headers.get('content-range');
      await route.fulfill({ status: res.status, headers: { ...cors, ...(cr ? { 'content-range': cr } : {}) }, body: Buffer.from(await res.arrayBuffer()) });
    } catch (e) { await route.abort(); }
  });
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, 'avis-' + n + '.png') });
// Le nombre d'avis arrive après le catalogue, sans bloquer la page : on attend sa réponse avant d'ouvrir une fiche.
const boot = async p => { const n = p.waitForResponse(r => r.url().includes('review_counts'), { timeout: 8000 }); await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0); await p.waitForFunction(() => !catChecking && catCheckedAt > 0, null, { timeout: 8000 }); await (await n).finished(); await p.waitForTimeout(100); };
async function login(p, uid, email, admin) {
  await boot(p); p.uid = uid;
  await p.evaluate(async ({ t, uid, email, admin }) => { await idbSet('account', { access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email, uid, admin }); await idbSet('sync', { uid, base: null, at: {}, lastAt: 0 }); }, { t: jwt(uid), uid, email, admin });
  await boot(p); await p.waitForFunction(() => CM.checkedAt > 0 && !CM.busy, null, { timeout: 8000 });
}
const click = (p, sel) => p.$eval(sel, b => b.click());
const txt = (p, sel) => p.$eval(sel, e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const refresh = p => p.evaluate(async () => { await refreshCatalog(); });
const check = p => p.evaluate(async () => { await cmCheck(true); });
const open = (p, id = R) => p.evaluate(id => openDetail(id), id);
const until = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false);
const write = async (p, t) => { await p.fill('#my-note', t); await p.waitForTimeout(700); };
const center = (p, sel) => p.$eval(sel, e => e.scrollIntoView({ block: 'center' }));
const errOf = p => p.$eval('#cm-err', e => e.hidden ? '' : e.textContent).catch(() => '');

// ---------- 0. Base sans avis.sql : rien ne change pour personne ----------
const old = await page('Ancienne base', MOBILE, true); await boot(old); await open(old);
ok(await txt(old, '.mynote .seg') === 'PrivéAmis', 'sans avis.sql : Privé et Amis seulement');
ok(!(await old.$('#rv-sec')) && !(await old.$('.detail .avg')) && !old.errors.length, 'sans avis.sql : ni section ni erreur'); await old.context().close();

// ---------- 1. Sans compte, recette sans avis ----------
const vis = await page('Visiteur', DESKTOP); await boot(vis); vis.calls.length = 0; await open(vis);
ok(!(await vis.$('#rv-sec')) && !(await vis.$('.avg')), 'aucun avis : rien sur la fiche');
ok(!vis.calls.some(c => /^reviews/.test(c)), 'aucun avis : aucune requête à l\'ouverture');
ok(await txt(vis, '.mynote .seg') === 'PrivéAmisTous', 'trois choix : Privé, Amis, Tous');
await click(vis, '.mynote [data-v="2"]');
ok(/compte est nécessaire/.test(await txt(vis, '#note-pub')) && await vis.$('#note-pub [data-act="cm-login"]'), 'sans compte : se connecter pour publier');
await click(vis, '#note-pub [data-act="rv-cancel"]'); ok(await vis.$eval('.mynote [data-v="0"]', b => b.classList.contains('on')), 'annuler : retour à Privé');

// ---------- 2. Camille : de « Amis » à « Tous » ----------
const cam = await page('Camille', MOBILE); await login(cam, CAM, 'camille@avis-e2e'); await open(cam);
await click(cam, '.mynote [data-v="2"]');
ok(/Écrire d'abord l'avis/.test(await txt(cam, '#note-pub')), 'sans texte : écrire d\'abord');
await write(cam, 'Très équilibré. J\'ai réduit le sirop à 10 mL.');
ok(/Donner d'abord une note/.test(await txt(cam, '#note-pub')), 'sans étoiles : noter d\'abord (mis à jour pendant la saisie)');
await cam.evaluate(id => commitRate(id, 4.5), R);
ok(/À publier pour tous : cet avis, la note de 4,5 ★ et le nom/.test(await txt(cam, '#note-pub')) && await cam.$('#cm-name-pub'), 'récapitulatif de ce qui part, nom affiché demandé');
ok(psql(`select count(*) from public.review_requests`) === '0', 'rien n\'est encore parti');
await click(cam, '[data-act="rv-send"]'); ok(/2 à 30 caractères/.test(await errOf(cam)), 'nom vide : refusé');
await cam.fill('#cm-name-pub', 'Camille'); await center(cam, '#note-pub'); await shot(cam, '1-recapitulatif');
await write(cam, 'Très équilibré, recette sur www.exemple.org'); ok(await cam.$eval('#cm-name-pub', i => i.value) === 'Camille', 'le nom saisi reste pendant la saisie de l\'avis');
await click(cam, '[data-act="rv-send"]'); ok(/ni lien ni adresse/.test(await errOf(cam)), 'lien refusé avant l\'envoi');
const T1 = 'Très équilibré. J\'ai réduit le sirop à 10 mL, l\'amaretto sucre déjà bien assez.';
await write(cam, T1); await click(cam, '[data-act="rv-send"]');
ok(await until(cam, () => /Envoyé à la modération/.test(document.querySelector('#note-pub').textContent)), 'envoyé : état affiché');
ok(await cam.$eval('.mynote [data-v="2"]', b => b.classList.contains('on')) && !(await cam.$('[data-act="rv-open"]')), '« Tous » est choisi, rien de plus à envoyer');
ok(psql(`select body || '|' || stars from public.review_requests where author = '${CAM}'`) === T1 + '|4.5', 'texte et étoiles en base');
await shot(cam, '2-en-attente'); await refresh(vis); ok(!(await vis.$('#rv-sec')), 'pas encore relu : invisible des autres');
await cam.evaluate(() => { S.notes.margarita = { text: 'Avis réservé aux invités.', pub: true, at: Date.now() }; save(); openDetail('margarita'); });
ok(await cam.$eval('.mynote [data-v="1"]', b => b.classList.contains('on')) && /Amis : visible par les invités/.test(await txt(cam, '#note-st')) && psql(`select count(*) from public.review_requests`) === '1', 'ancien avis « Public » : devenu « Amis », jamais envoyé');
await cam.evaluate(() => { S.recipes.push({ id: 'r-perso', name: 'Perso', origin: 'Original', by: 'me', method: 'Shaker', glass: 'Coupe', flavor: {}, tags: [], ings: [{ id: 'gin', qty: 4, unit: 'cl' }], steps: [], note: '', parent: '' }); openDetail('r-perso'); });
ok(await txt(cam, '.mynote .seg') === 'PrivéAmis', 'création perso : pas de « Tous »');

// ---------- 3. Max relit ----------
const max = await page('Max', DESKTOP); await login(max, MAX, 'max@avis-e2e');
ok(await max.$eval('.data-badge', b => b.textContent) === '1', 'pastille de la modération');
await max.evaluate(() => navView('data')); ok(/1 avis à relire/.test(await txt(max, '#view')), 'Données annonce l\'avis à relire');
await max.evaluate(() => navView('mod')); ok(/Amaretto Sour · Camille/.test(await txt(max, '[id^="rq-"]')) && (await txt(max, '[id^="rq-"]')).includes(T1), 'avis, recette et auteur dans la file');
ok(!(await max.$('[data-act="rv-kill-open"]')), 'un modérateur ne peut pas supprimer un compte');
await shot(max, '3-moderation'); await click(max, '[data-act="rv-dec"][data-v="accept"]');
ok(await until(max, () => /Aucun avis à relire/.test(document.querySelector('#view').textContent)), 'publié : la file est vide');
for (const [id, s, t] of [[R1, 5, 'Servi à six pour Noël, tout le monde en a repris. Prévoir les citrons.'], [R2, 4, 'Mousse parfaite avec un premier shaker sans glace.\n\nUn peu fort en citron à mon goût <b>vraiment</b>. ' + 'Encore un peu de texte pour dépasser quatre lignes sur un téléphone. '.repeat(4)], [BOB, 1, 'Nul. Les auteurs de ce site sont des idiots.']]) {
  const q = await as(id, 'review_submit', { p_recipe: R, p_body: t, p_stars: s, p_consent: true }); await as(MAX, 'review_decide', { p_id: q, p_decision: 'accept' }); }

// ---------- 4. Le visiteur lit ----------
await refresh(vis); ok(await until(vis, () => document.querySelectorAll('#rv-sec .rv').length === 2), 'fiche ouverte : les deux avis les plus récents arrivent seuls');
ok(await txt(vis, '.detail .avg') === '4 avis' && /Lire les 4 avis/.test(await txt(vis, '#rv-sec')), 'nombre d\'avis en haut et en bas');
ok(await vis.evaluate(() => { const b = document.querySelector('.d-full'); return b.firstElementChild.id === 'rv-sec'; }), 'section Avis en bas de la fiche');
ok(!(await vis.$('#rv-sec b b')) && /<b>vraiment<\/b>/.test(await txt(vis, '#rv-sec')), 'le texte d\'un avis ne devient jamais du HTML');
await center(vis, '#rv-sec'); await shot(vis, '4-fiche-pc');
await open(cam); await refresh(cam); await until(cam, () => document.querySelectorAll('#rv-sec .rv').length === 2); await center(cam, '#rv-sec'); await shot(cam, '5-fiche-mobile');
vis.calls.length = 0; await open(vis); await vis.waitForTimeout(200); ok(!vis.calls.length, 'fiche rouverte : avis gardés, aucune requête');
await click(vis, '[data-act="rv-all"]'); ok(await until(vis, () => document.querySelectorAll('.rv-page .rv').length === 4), 'liste complète');
ok(/Du plus récent au plus ancien. Chaque avis est relu .* Aucun n'est payé/.test(await txt(vis, '.rv-page')) && !(await vis.$('[data-act="rv-next"]')), 'ordre, relecture et absence de contrepartie dits');
await shot(vis, '6-liste'); const BAD = psql(`select id from public.reviews where author = '${BOB}'`);
await click(vis, `[data-act="rv-report"][data-id="${BAD}"]`); ok(/ou écrire à/.test(await txt(vis, '.rv-form')) && await vis.$('.rv-form a[href^="mailto:"]'), 'signaler sans compte : par e-mail');
await vis.goBack(); ok(await until(vis, () => sheetState && sheetState.type === 'detail'), 'retour du navigateur : la fiche');

// ---------- 5. Camille : publié, modifié, signale ----------
await check(cam); ok(/Publié pour tous le .*, signé Camille/.test(await txt(cam, '#note-pub')), 'publié : dit sur sa fiche');
ok(+(await cam.$eval('.nav .data-badge', b => b.textContent)) === 1, 'pastille : une décision à voir');
await write(cam, T1 + ' Ajout.'); ok(/Envoyer la modification/.test(await txt(cam, '#note-pub')), 'texte changé : proposer d\'envoyer la modification');
await click(cam, '[data-act="rv-open"]'); await click(cam, '[data-act="rv-send"]');
ok(await until(cam, () => /Modification envoyée le .*version publiée reste en ligne/.test(document.querySelector('#note-pub').textContent)), 'modification en attente, version publiée gardée');
await click(cam, '[data-act="rv-all"]'); await until(cam, () => document.querySelectorAll('.rv-page .rv').length === 4);
ok(/Mon avis/.test(await txt(cam, `#rv-${psql(`select id from public.reviews where author = '${CAM}'`)}`)), 'son propre avis ne se signale pas');
await click(cam, `[data-act="rv-report"][data-id="${BAD}"]`); await center(cam, '.rv-form'); await shot(cam, '7-signaler'); await click(cam, '[data-act="rv-report-send"]');
ok(await until(cam, () => /Signalement envoyé, merci/.test(document.querySelector('#toast').textContent)), 'signalement envoyé');
for (const id of [R1, R2]) await as(id, 'review_report', { p_review: +BAD, p_reason: 'choquant' });
await refresh(vis); ok(await until(vis, () => /3 avis/.test(document.querySelector('.detail .avg').textContent)), '3 signalements : masqué, le nombre suit');
await cam.evaluate(() => { closeSheetRaw(); navView('data'); }); ok(/Mes avis.*Amaretto Sour · Publié, modification en attente/.test(await txt(cam, '#view')), 'Données › Mes avis');

// ---------- 6. Refus, retrait par l'auteur ----------
await check(max); await max.evaluate(() => { const b = document.querySelector('[data-act="rv-dec"][data-v="refuse"]'), c = b.closest('.mod-card'); c.querySelector('select').value = 'autre'; c.querySelector('textarea').value = 'Ajout inutile.'; b.click(); });
await until(max, () => /Aucun avis à relire/.test(document.querySelector('#view').textContent)); await open(cam); await check(cam);
ok(/Publié pour tous.*Modification refusée par la modération. Motif : Autre : « Ajout inutile. »/.test(await txt(cam, '#note-pub')), 'refus : motif et réponse affichés');
await shot(cam, '8-refus'); await click(cam, '.mynote [data-v="0"]'); ok(/sera retiré tout de suite/.test(await txt(cam, '#note-pub')), 'passer à Privé : confirmer le retrait');
await click(cam, '[data-act="rv-off"]'); ok(await until(cam, () => document.querySelector('.mynote [data-v="0"]').classList.contains('on')), 'retiré : de nouveau privé');
ok(psql(`select count(*) from public.reviews where author = '${CAM}'`) === '0' && await cam.$eval('#my-note', t => t.value.length > 20), 'plus rien en ligne, le texte reste sur l\'appareil');

// ---------- 7. Ada supprime le compte de Bob ----------
psql(`insert into storage.objects (bucket_id, name) values ('user-photos', '${BOB}/x.jpg')`);
psql(`insert into vault.decrypted_secrets values ('zeste_brevo', 'xkeysib-test') on conflict (name) do nothing; truncate net.calls`);
const ada = await page('Ada', DESKTOP); await login(ada, ADA, 'ada@avis-e2e', true); await ada.evaluate(() => navView('mod'));
ok(/Bob .*masqué.*Insultant/.test(await txt(ada, '[id^="rf-"]')), 'avis signalé et masqué dans la file');
await click(ada, '[id^="rf-"] [data-act="rv-kill-open"]'); await ada.waitForSelector('#adm-why'); await center(ada, '#adm-why'); await shot(ada, '9-suppression');
await click(ada, '[data-act="rv-kill"]'); ok(/10 caractères/.test(await errOf(ada)) && psql(`select count(*) from auth.users where id = '${BOB}'`) === '1', 'sans motif : rien ne se passe');
await ada.fill('#adm-why', 'Insultes dans un avis publié.'); await click(ada, '[data-act="rv-kill"]');
ok(await until(ada, () => /Compte supprimé, motif envoyé/.test(document.querySelector('#toast').textContent)), 'compte supprimé');
ok(psql(`select (select count(*) from auth.users where id = '${BOB}') || '|' || (select count(*) from public.reviews where id = ${BAD}) || '|' || (select count(*) from storage.objects where name like '${BOB}/%')`) === '0|0|0', 'compte, avis et photos effacés');
ok(/Insultes dans un avis/.test(psql(`select body ->> 'textContent' from net.calls order by id desc limit 1`)), 'e-mail avec le motif'); psql(`delete from vault.decrypted_secrets where name = 'zeste_brevo'`);

// ---------- 8. Suppression de son compte : garder ou effacer ses avis ----------
const ode = await page('Ode', MOBILE); await login(ode, R1, 'r1@avis-e2e'); await ode.evaluate(() => navView('data')); await click(ode, '[data-act="acc-del"]');
ok(/signés « Ancien membre ».*Effacer aussi mon avis publié/.test(await txt(ode, '#acc-panel')), 'prévenu : l\'avis reste, ou s\'efface aussi'); await center(ode, '#acc-del-rv'); await shot(ode, '10-supprimer-compte');
await click(ode, '[data-act="acc-del-send"]'); await ode.waitForSelector('#acc-code'); await ode.fill('#acc-code', '123456'); await click(ode, '[data-act="acc-del-go"]');
ok(await until(ode, () => !ACC.s), 'compte supprimé'); ok(psql(`select string_agg(author_name, ',' order by author_name) from public.reviews`) === 'Ancien membre,Yanis R.', 'avis gardé, signé « Ancien membre »');
const yan = await page('Yanis', MOBILE); await login(yan, R2, 'r2@avis-e2e'); await yan.evaluate(() => navView('data')); await click(yan, '[data-act="acc-del"]'); await click(yan, '#acc-del-rv');
await click(yan, '[data-act="acc-del-send"]'); await yan.waitForSelector('#acc-code'); await yan.fill('#acc-code', '123456'); await click(yan, '[data-act="acc-del-go"]'); ok(await until(yan, () => !ACC.s), 'compte supprimé (case cochée)');
ok(psql(`select string_agg(author_name, ',') from public.reviews`) === 'Ancien membre', 'case cochée : avis effacé avec le compte');
await refresh(vis); await open(vis); await until(vis, () => /Ancien membre/.test((document.querySelector('#rv-sec') || {}).textContent || '')); ok(/Ancien membre/.test(await txt(vis, '#rv-sec')) && /Signaler un avis/.test(await txt(vis, '#rv-sec')), 'un seul avis : signaler reste possible');

for (const p of [vis, cam, max, ada, ode, yan]) ok(!p.errors.length, `aucune erreur JS (${p.label}) ${p.errors.join(' ; ')}`);
psql(`delete from auth.users where email like '%@avis-e2e'; delete from public.reviews; delete from public.recipes where id in ('${R}', 'margarita')`);
await browser.close(); web.close();
console.log(`\nAvis publics (situation) : ${pass} OK, ${fail} échec(s)`);
process.exit(fail ? 1 : 0);
