/* Zeste : avis publics sur les recettes, et suppression d'un compte par un admin (voir supabase/avis.sql).
   Chargé avant app.js : ce fichier ne définit que des fonctions et des constantes, appelées par app.js, communaute.js et compte.js.

   - Lecture, sans compte : le nombre d'avis par recette (vue review_counts) est relu avec le catalogue et gardé dans IndexedDB (clé
     'avis'). Une fiche ne demande des avis à la base que si la recette en a : les deux plus récents, puis toute la liste à la demande.
     Tant que avis.sql n'est pas lancé, la vue n'existe pas : RV.on reste faux et rien de tout cela ne s'affiche.
   - Écriture : « Mon avis » est réglé sur Privé, Amis (invités d'une party) ou Tous. « Tous » montre d'abord ce qui part (texte, étoiles,
     nom affiché) ; l'avis est envoyé à la modération et n'apparaît qu'une fois relu. Le texte reste dans S.notes (all : proposé à tous) ;
     l'état vient de la base (reviews_mine). Un ancien avis « Public » est devenu « Amis » : il n'est jamais envoyé sans cette étape.
   - Modération : avis à relire, avis signalés ou masqués, dans l'écran Modération. Un admin peut y supprimer un compte. */
'use strict';

const RV = { on: false, counts: {}, lists: {}, full: {}, mine: null, queue: [], flagged: [] };
const RV_PAGE = 30, RV_FRESH = 10 * 60e3, RV_MIN = 10, RV_MAX = 600;
const RV_WHY = [['choquant', 'Insultant, haineux ou choquant'], ['horssujet', 'Hors sujet ou publicité'], ['faux', 'Faux avis'], ['perso', "Informations sur une personne"], ['alcool', 'Pousse à boire vite ou beaucoup'], ['autre', 'Autre']];
const rvWhy = c => (RV_WHY.find(x => x[0] === c) || ['', c || ''])[1];
const rvStars = v => `<span class="st" aria-label="${fmtRating(+v)} sur 5">${fmtRating(+v)} ★</span>`;
const rvNum = n => `${n} avis`;
/* Recette dont on lit les avis : la copie publique d'une création publiée. Ni « ma version » ni recette d'un hôte de party. */
const rvKey = r => r && !r.host && !r.ver ? r.pubId || r.id : '';
const rvN = r => RV.on ? RV.counts[rvKey(r)] || 0 : 0;
const rvName = k => { const r = BUILTIN.get(k) || realS().recipes.find(x => x.pubId === k || x.id === k); return r ? r.name : k; };
/* Mêmes règles que review_clean() et review_has_link() dans la base. */
const rvClean = t => String(t || '').replace(/[\u0001-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s*\n\s*\n\s*/g, '\n\n').trim();
const RV_LINK = /(https?:|www\.|[a-z0-9-]+\.(com|fr|net|org|io|co|ch|app|shop|xyz|info|biz|tv|ly|gg)(?![a-z0-9_])|\S+@\S+\.\S+)/i;

/* ---------- nombre d'avis, avec le catalogue ---------- */
async function rvLoadCached() {
  try { const c = await idbGet('avis'); if (c && c.counts) { RV.on = true; RV.counts = c.counts; } } catch (e) { }
}
async function rvRefresh() {
  let rows;
  try { rows = await (await sbGet('review_counts?select=recipe_id,n&order=recipe_id.asc')).json(); }
  catch (e) { if (/^Supabase 4/.test(e.message)) RV.on = false; return; } // base sans avis.sql ; hors ligne, la dernière lecture reste
  if (!Array.isArray(rows)) return;
  const counts = Object.fromEntries(rows.filter(x => x && typeof x.recipe_id === 'string' && +x.n > 0).map(x => [x.recipe_id, +x.n]));
  const was = canon(RV.counts), first = !RV.on;
  RV.on = true; RV.counts = counts;
  if (!first && canon(counts) === was) return;
  RV.lists = {};
  try { await idbSet('avis', { counts }); } catch (e) { }
  rvRepaint();
}

/* ---------- lecture ---------- */
async function rvFetch(key, n, from) {
  const rows = await (await sbGet(`reviews?select=id,author_name,stars,body,published_at,edited_at&recipe_id=eq.${encodeURIComponent(key)}&hidden=is.false&order=published_at.desc,id.desc&limit=${n}&offset=${from || 0}`)).json();
  return Array.isArray(rows) ? rows.filter(x => x && x.body && +x.stars > 0) : [];
}
const rvItem = (x, more) => `<article class="rv" id="rv-${+x.id}"><p>${esc(x.body)}</p><div class="by"><b>${esc(x.author_name)}</b>${rvStars(x.stars)}<span>${cmFmtDate(x.published_at)}${x.edited_at ? ', modifié' : ''}</span>${more || ''}</div></article>`;
/* En bas de la fiche : les deux avis les plus récents. La liste complète, avec « Signaler », s'ouvre à part. */
function rvHTML(r) {
  const n = rvN(r), key = rvKey(r); if (!n) return '';
  const c = RV.lists[key];
  return `<section class="sec rv-sec" id="rv-sec" data-k="${esc(key)}"><h2>Avis</h2><div class="rvs two">${c ? c.rows.map(x => rvItem(x)).join('') : '<p class="hint">Chargement…</p>'}</div>
    <p class="rv-foot"><button type="button" class="rv-more" data-act="rv-all" data-id="${esc(r.id)}">${n > 2 ? `Lire les ${rvNum(n)}` : 'Signaler un avis'}</button><span class="hint">Avis relus avant publication.</span></p></section>`;
}
async function rvFill() {
  const el = $('#rv-sec'); if (!el) return;
  const key = el.dataset.k, c = RV.lists[key];
  if (c && Date.now() - c.at < RV_FRESH) return;
  let rows = null;
  try { rows = await rvFetch(key, 2); RV.lists[key] = { at: Date.now(), rows }; } catch (e) { }
  const now = $('#rv-sec'); if (!now || now.dataset.k !== key) return;
  if (rows && !rows.length) { now.remove(); return; }
  if (rows) now.querySelector('.rvs').innerHTML = rows.map(x => rvItem(x)).join('');
  else if (!c) now.querySelector('.rvs').innerHTML = '<p class="hint">Avis indisponibles hors ligne.</p>';
}
/* Tous les avis d'une recette, du plus récent au plus ancien, par pages de 30. */
function openReviews(id, keep) {
  const r = S.recipes.find(x => x.id === id), sh = $('#sheet'); if (!r) { closeSheet(); return; }
  const key = rvKey(r), st = keep ? sh.scrollTop : 0;
  if (!keep) { keepSheetScroll(); UI.rvReport = null; RV.full[key] = null; }
  sheetState = { type: 'avis', id };
  const f = RV.full[key], own = new Set(RV.mine ? RV.mine.live.map(x => x.id) : []);
  const list = !f ? '<p class="hint">Chargement…</p>' : f.err ? '<p class="hint">Avis indisponibles hors ligne.</p>' : !f.rows.length ? '<p class="hint">Aucun avis pour le moment.</p>'
    : f.rows.map(x => UI.rvReport === x.id ? rvItem(x) + rvReportHTML(x, r) : rvItem(x, own.has(x.id) ? '<span class="rep">Mon avis</span>' : `<button type="button" class="rv-more rep" data-act="rv-report" data-id="${+x.id}" aria-label="Signaler l'avis de ${esc(x.author_name)}">Signaler</button>`)).join('');
  sh.innerHTML = `<div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost back-c" data-act="back" aria-label="Retour à la recette">‹ <span>Retour</span></button></div></div>
  <div class="sheet-body"><div class="inner rv-page"><header><p class="eyebrow">${esc(r.name)}</p><h1 class="view">Avis</h1>${avgHTML(r, true)}</header>
    <div class="rvs">${list}</div>
    ${f && !f.err && !f.end ? `<div class="row-btns"><button type="button" class="btn small" data-act="rv-next" data-id="${esc(id)}">Afficher la suite</button></div>` : ''}
    <p class="hint">Du plus récent au plus ancien. Chaque avis est relu par la modération avant sa publication. Aucun n'est payé ni récompensé.</p></div></div>`;
  showSheet(); sh.scrollTop = st;
  if (!keep) pushNav();
  if (!f) rvNext(id);
}
async function rvNext(id) {
  const key = rvKey(S.recipes.find(x => x.id === id)), f = RV.full[key] || { rows: [] };
  try { const rows = await rvFetch(key, RV_PAGE, f.rows.length); RV.full[key] = { rows: [...f.rows, ...rows.filter(x => !f.rows.some(y => y.id === x.id))], end: rows.length < RV_PAGE }; }
  catch (e) { if (f.rows.length) { toast('Avis indisponibles hors ligne'); return; } RV.full[key] = { rows: [], err: true }; }
  if (sheetState && sheetState.type === 'avis' && sheetState.id === id) openReviews(id, true);
}
function rvReportHTML(x, r) {
  const cancel = cmBtn('rv-report-cancel', x.id, 'Annuler', 'ghost');
  if (!cmLogged()) return `<div class="rv-form"><p>Un compte est nécessaire pour signaler un avis, ou écrire à <a href="mailto:${ZESTE_CONTACT}?subject=${encodeURIComponent(`Signalement : avis n° ${x.id} sur ${r.name}`)}">${ZESTE_CONTACT}</a>.</p><div class="row-btns">${cmBtn('cm-login', r.id, 'Se connecter')}${cancel}</div></div>`;
  return `<div class="rv-form"><label class="field" for="rv-rep-why"><span>Motif du signalement</span><select id="rv-rep-why">${opts(RV_WHY, 'choquant')}</select></label>
    <label class="field" for="rv-rep-note"><span>Précision (facultatif)</span><textarea id="rv-rep-note" rows="2" maxlength="500"></textarea></label>
    <p class="hint">Lu par la modération. L'auteur ne sait pas qui a signalé.</p>${cmErrHTML}
    <div class="row-btns">${cmBtn('rv-report-send', x.id, 'Envoyer le signalement', 'danger')}${cancel}</div></div>`;
}

/* ---------- mon avis : Privé, Amis, Tous ---------- */
// « Tous » n'est proposé que pour une recette que tout le monde voit, et jamais pour sa propre création.
const rvCan = r => RV.on && !partyLens() && !!r && !r.host && !r.ver && !r.pubId && BUILTIN.has(r.id) && r.cmAuthor !== ((ACC.s || {}).uid || '-');
const rvText = id => rvClean((S.notes[id] || {}).text);
function rvState(key) {
  const m = RV.mine || { live: [], asks: [] }, asks = m.asks.filter(x => x.recipe_id === key);
  const live = m.live.find(x => x.recipe_id === key) || null, pend = asks.find(x => x.state === 'pending') || null, last = asks[0] || null;
  return { live, pend, no: !pend && last && ['refused', 'removed'].includes(last.state) ? last : null };
}
/* Avis proposé à tous ? Tant que l'état n'est pas lu (hors ligne), la marque gardée avec l'avis fait foi. */
function rvAll(r) {
  if (!cmLogged() || !rvCan(r)) return false;
  const s = rvState(rvKey(r)), mark = !!(S.notes[r.id] || {}).all;
  return !!(s.live || s.pend) || (mark && (!RV.mine || !!s.no));
}
const rvVis = r => rvAll(r) ? '2' : (S.notes[r.id] || {}).pub ? '1' : '0';
const rvSegHTML = r => { const v = UI.rvPub === r.id ? '2' : rvVis(r); return `<div class="seg mini" role="group" aria-label="Qui voit cet avis">${[['0', 'Privé'], ['1', 'Amis'], ...(rvCan(r) ? [['2', 'Tous']] : [])].map(([k, l]) => `<button data-act="note-vis" data-id="${esc(r.id)}" data-v="${k}" class="${v === k ? 'on' : ''}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>`; };
/* Sous le texte : récapitulatif avant l'envoi, confirmation du retrait, ou état de l'avis proposé. */
function rvMineHTML(r) {
  const b = (act, label, cls) => cmBtn(act, r.id, label, cls), rt = +S.ratings[r.id] || 0;
  if (UI.rvPub === r.id) {
    const no = (t, more) => `<p>${t}</p><div class="row-btns">${more || ''}${b('rv-cancel', 'Annuler', 'ghost')}</div>`;
    if (!cmLogged()) return no('Un compte est nécessaire pour publier un avis : il est signé de son nom affiché.', cmBtn('cm-login', r.id, 'Se connecter', 'primary'));
    const n = rvText(r.id).length;
    if (n < RV_MIN) return no(`Écrire d'abord l'avis, en ${RV_MIN} caractères au moins.`);
    if (n > RV_MAX) return no(`Un avis publié a ${RV_MAX} caractères au plus. Celui-ci en a ${n}.`);
    if (!rt) return no("Donner d'abord une note : elle est publiée avec l'avis.");
    return `<p>À publier pour tous : cet avis, la note de ${fmtRating(rt)} ★ et le nom ${CM.name ? `<b>${esc(CM.name)}</b>` : 'affiché choisi ici'}.</p>
      ${CM.name ? '' : `<label class="field" for="cm-name-pub"><span>Nom affiché (2 à 30 caractères)</span><input type="text" id="cm-name-pub" maxlength="30" autocomplete="nickname" placeholder="Prénom ou pseudo"></label>`}
      <p class="hint">Relu par la modération avant d'apparaître dans l'appli et sur le site. Il peut être retiré à tout moment. <button type="button" class="linkish" data-act="view" data-v="terms">Conditions d'utilisation</button></p>${cmErrHTML}
      <div class="row-btns">${b('rv-send', 'Envoyer', 'primary')}${b('rv-cancel', 'Annuler', 'ghost')}</div>`;
  }
  const s = rvState(rvKey(r));
  if (UI.rvOff && UI.rvOff.id === r.id) return `<p>${s.live ? "L'avis publié sera retiré tout de suite." : 'La demande sera annulée.'} Le texte reste ici.</p>${cmErrHTML}<div class="row-btns">${b('rv-off', "Retirer l'avis", 'danger')}${b('rv-cancel', 'Annuler', 'ghost')}</div>`;
  if (!rvAll(r)) return '';
  if (!RV.mine) return "<p class=\"hint\">Proposé à tous. État indisponible hors ligne.</p>";
  const sent = s.pend || s.live, out = [], why = q => `${esc(rvWhy(q.code))}${q.answer ? ` : « ${esc(q.answer)} »` : ''}`;
  if (s.live) out.push(s.live.hidden ? '<p class="warn">Masqué après des signalements, en attente de la décision de la modération.</p>' : `<p class="hint">Publié pour tous le ${cmFmtDate(s.live.published_at)}, signé ${esc(CM.name || 'Membre')}.</p>`);
  if (s.pend) out.push(`<p class="hint">${s.live ? 'Modification envoyée' : 'Envoyé à la modération'} le ${cmFmtDate(s.pend.created_at)}${s.live ? '. La version publiée reste en ligne en attendant.' : ", visible de tous une fois relu."}</p>`);
  if (s.no) out.push(`<p class="warn">${s.no.state === 'removed' ? 'Avis retiré par la modération' : s.live ? 'Modification refusée par la modération' : 'Refusé par la modération'}. Motif : ${why(s.no)}</p>`);
  const cur = rvText(r.id), diff = q => q.body !== cur || +q.stars !== rt;
  if (s.no ? diff(s.no) || !s.live : sent && diff(sent)) out.push(cur.length >= RV_MIN ? `<div class="row-btns">${b('rv-open', s.no && !s.live ? 'Proposer de nouveau' : 'Envoyer la modification')}</div>` : '');
  return out.join('');
}
/* Repeint ce bloc sans toucher au texte en cours de saisie. */
function rvPaintMine(id) {
  const el = $('#note-pub'), r = S.recipes.find(x => x.id === id); if (!el || !r || !$('#my-note') || $('#my-note').dataset.id !== id) return;
  const nm = $('#cm-name-pub'), keep = nm ? nm.value : null;
  el.innerHTML = rvMineHTML(r);
  if (keep != null && $('#cm-name-pub')) $('#cm-name-pub').value = keep;
  const sg = document.querySelector('.mynote .seg'); if (sg) sg.outerHTML = rvSegHTML(r);
  const h = $('#note-st'); if (h) h.textContent = noteHint(S.notes[id], r);
}
/* Après une lecture de la base : fiche ouverte mise à jour, sans fermer un formulaire ni déplacer la page. */
function rvRepaint() {
  if (!sheetState || sheetState.type !== 'detail') return;
  const r = S.recipes.find(x => x.id === sheetState.id); if (!r) return;
  if (!UI.rvPub && !UI.rvOff) rvPaintMine(r.id);
  const el = $('#rv-sec'), full = document.querySelector('.detail .d-full');
  if (full && !!el !== !!rvN(r)) { if (el) el.remove(); else full.insertAdjacentHTML('afterbegin', rvHTML(r)); }
  const av = document.querySelector('.detail .avg'), h = avgHTML(r);
  if (av) av.outerHTML = h; else if (h) { const rate = document.querySelector('.detail .rate'); if (rate) rate.insertAdjacentHTML('beforebegin', h); }
  rvFill();
}
/* Choix de qui voit l'avis. Renvoie true si ce fichier s'en charge (« Tous », ou retrait d'un avis proposé à tous). */
function rvVisClick(id, v) {
  const r = S.recipes.find(x => x.id === id), all = rvAll(r);
  if (v === '2') { if (!all) UI.rvPub = id; UI.rvOff = null; rvPaintMine(id); if (!all && cmLogged() && !rvText(id)) $('#my-note').focus(); return true; }
  const was = UI.rvPub; UI.rvPub = null;
  if (all) { UI.rvOff = { id, v }; rvPaintMine(id); return true; }
  if (was) rvPaintMine(id);
  return false;
}
function rvMsg(e) {
  const m = String((e && e.message) || e || '');
  if (/étoiles requises/.test(m)) return "Donner d'abord une note.";
  if (/10 à 600 caractères/.test(m)) return `Un avis publié a de ${RV_MIN} à ${RV_MAX} caractères.`;
  if (/lien refusé/.test(m)) return 'Un avis ne contient ni lien ni adresse e-mail.';
  if (/sa propre recette/.test(m)) return "L'auteur d'une recette ne publie pas d'avis sur elle.";
  if (/en attente/.test(m)) return '10 avis au plus en attente de relecture : attendre une réponse de la modération.';
  if (/avis aujourd/.test(m)) return '30 avis par jour au plus : réessayer demain.';
  if (/avis déjà signalé/.test(m)) return 'Avis déjà signalé depuis ce compte.';
  if (/avis introuvable/.test(m)) return 'Avis introuvable : il a peut-être été retiré entre-temps.';
  if (/compte introuvable/.test(m)) return 'Compte introuvable : il a peut-être déjà été supprimé.';
  if (/compte admin/.test(m)) return "Le compte d'un admin ne se supprime pas ici.";
  if (/réservé aux admins/.test(m)) return 'Réservé aux admins.';
  return cmMsg(e);
}
async function rvSend(id, b) {
  flushNote();
  const r = S.recipes.find(x => x.id === id), text = rvText(id); if (!rvCan(r)) return;
  if (RV_LINK.test(text)) { cmErr(rvMsg('lien refusé')); return; }
  const nf = $('#cm-name-pub');
  if (nf) { const n = cmNameClean(nf.value), e = cmNameErr(n); if (e) { cmErr(e); nf.focus(); return; } }
  b.disabled = true;
  try {
    if (nf) await cmSaveName(nf.value);
    await cmRpc('review_submit', { p_recipe: rvKey(r), p_body: text, p_stars: +S.ratings[id], p_consent: true });
    S.notes[id] = Object.assign({}, S.notes[id], { pub: true, all: true }); save();
    UI.rvPub = null; await rvMineLoad(true);
    toast('Avis envoyé à la modération : visible de tous après relecture'); rvPaintMine(id);
  } catch (e) { b.disabled = false; cmErr(rvMsg(e)); }
}
async function rvOff(id, b) {
  const r = S.recipes.find(x => x.id === id), v = UI.rvOff ? UI.rvOff.v : '0', key = rvKey(r); b.disabled = true;
  try {
    const n = await cmRpc('review_withdraw', { p_recipe: key });
    const note = Object.assign({}, S.notes[id] || { text: '', at: Date.now() }, { pub: v === '1' }); delete note.all;
    if (note.text || note.pub) S.notes[id] = note; else delete S.notes[id];
    save(); UI.rvOff = null; rvForget(key, n);
    await rvMineLoad(true); toast(n ? 'Avis retiré' : 'Demande annulée');
    if (sheetState && sheetState.type === 'detail' && sheetState.id === id) openDetail(id, true);
  } catch (e) { b.disabled = false; cmErr(rvMsg(e)); }
}
// Avis retiré à l'instant : le compte affiché suit, sans attendre la prochaine lecture.
function rvForget(key, n) { delete RV.lists[key]; if (n && RV.counts[key]) { RV.counts[key]--; if (!RV.counts[key]) delete RV.counts[key]; } }
/* Ses avis. Demandés seulement à qui peut en avoir : un nom affiché, ou un avis proposé à tous sur cet appareil. */
async function rvMineLoad(force) {
  if (!force && !(RV.on && (CM.name || Object.values(realS().notes || {}).some(n => n && n.all)))) { RV.mine = null; return; }
  try { const j = await cmRpc('reviews_mine'); if (j && Array.isArray(j.live) && Array.isArray(j.asks)) RV.mine = j; } catch (e) { }
}
const rvNews = () => RV.mine ? RV.mine.asks.filter(x => x.state !== 'pending' && Date.parse(x.decided_at) > (realS().cmSeen || 0)) : [];
/* Données › Mes avis. */
function rvDataHTML() {
  if (!RV.mine) return '';
  const keys = [...new Set([...RV.mine.asks.filter(x => x.state !== 'accepted').map(x => x.recipe_id), ...RV.mine.live.map(x => x.recipe_id)])]; if (!keys.length) return '';
  const news = new Set(rvNews().map(x => x.recipe_id));
  const label = k => { const s = rvState(k); return s.live ? (s.live.hidden ? 'Masqué' : s.pend ? 'Publié, modification en attente' : 'Publié') : s.pend ? 'En attente de relecture' : s.no && s.no.state === 'removed' ? 'Retiré par la modération' : 'Refusé'; };
  return `<section class="panel"><h2>Mes avis</h2><ul class="plain cm-list">${keys.map(k => `<li>${BUILTIN.has(k) ? `<button type="button" class="linkish" data-act="open" data-id="${esc(k)}">${esc(rvName(k))}</button>` : esc(rvName(k))} · ${label(k)}${news.has(k) ? ' <span class="new-dot">nouveau</span>' : ''}</li>`).join('')}</ul></section>`;
}

/* ---------- modération ---------- */
async function rvModLoad() {
  if (!RV.on) { RV.queue = []; RV.flagged = []; return; }
  try { const j = await cmRpc('reviews_mod'); RV.queue = j.queue; RV.flagged = j.flagged; } catch (e) { }
}
const rvModCount = () => RV.queue.length + RV.flagged.filter(x => x.reports.length).length;
const rvQuote = x => `<blockquote class="rv"><p>${esc(x.body)}</p><div class="by">${rvStars(x.stars)}</div></blockquote>`;
const rvRecLink = k => BUILTIN.has(k) ? `<button type="button" class="linkish" data-act="open" data-id="${esc(k)}">${esc(rvName(k))}</button>` : esc(rvName(k));
const rvAns = (id, label) => `<label class="field" for="rv-code-${id}"><span>${label}</span><select id="rv-code-${id}">${opts(RV_WHY, 'choquant')}</select></label>
  <label class="field" for="rv-ans-${id}"><span>Réponse à l'auteur (facultatif)</span><textarea id="rv-ans-${id}" rows="2" maxlength="1000"></textarea></label>`;
const rvReset = x => x.author && x.author_name && x.author_name !== 'Membre' ? cmBtn('cm-reset-name', x.author, UI.confirm === 'cm-name:' + x.author ? 'Confirmer : remettre le nom à zéro' : 'Remettre le nom à zéro', 'ghost') : '';
function rvQueueCard(x) {
  const v = (a, l, cls) => cmBtn('rv-dec', x.id, l, cls).replace('data-id', `data-v="${a}" data-id`);
  return `<article class="mod-card" id="rq-${+x.id}"><p class="eyebrow">${rvRecLink(x.recipe_id)} · <b>${esc(x.author_name || 'sans nom affiché')}</b> · ${cmFmtDate(x.created_at)}</p>
    ${rvQuote(x)}${x.live ? `<details><summary>Version publiée, en ligne en attendant</summary>${rvQuote(x.live)}</details>` : ''}
    <div class="mod-decide">${rvAns('q' + +x.id, 'Motif (en cas de refus)')}<div class="row-btns">${v('accept', 'Publier', 'primary')}${v('refuse', 'Refuser', 'danger')}${rvReset(x)}</div></div>
    ${admKillHTML(x.author, x.author_name, 'rq' + x.id)}</article>`;
}
function rvFlagCard(x) {
  const v = (a, l, cls) => cmBtn('rv-mod', x.id, l, cls).replace('data-id', `data-v="${a}" data-id`);
  return `<article class="mod-card" id="rf-${+x.id}"><p class="eyebrow">${rvRecLink(x.recipe_id)} · <b>${esc(x.author_name)}</b> · ${cmFmtDate(x.published_at)}${x.hidden ? ' · <b>masqué</b>' : ''}</p>
    ${rvQuote(x)}${x.reports.length ? `<ul class="plain">${x.reports.map(y => `<li><b>${esc(rvWhy(y.reason))}</b> · ${cmFmtDate(y.created_at)}${y.note ? ` · « ${esc(y.note)} »` : ''}</li>`).join('')}</ul>` : '<p class="hint">Masqué par la modération, sans signalement ouvert.</p>'}
    <div class="mod-decide">${rvAns('f' + +x.id, 'Motif (en cas de retrait)')}<div class="row-btns">${x.hidden ? v('show', 'Réafficher') : v('hide', 'Masquer') + v('close', 'Classer sans suite')}${v('remove', "Retirer l'avis", 'danger')}${rvReset(x)}</div></div>
    ${admKillHTML(x.author, x.author_name, 'rf' + x.id)}</article>`;
}
const rvModHTML = () => !RV.on ? '' : `<section class="panel"><div class="shead"><h2>Avis à relire</h2><span class="count">${RV.queue.length}</span></div>${RV.queue.length ? RV.queue.map(rvQueueCard).join('') : '<p class="hint">Aucun avis à relire.</p>'}</section>
  <section class="panel"><div class="shead"><h2>Avis signalés ou masqués</h2><span class="count">${RV.flagged.length}</span></div>${RV.flagged.length ? RV.flagged.map(rvFlagCard).join('') : '<p class="hint">Aucun avis signalé.</p>'}</section>`;
async function rvModDo(b, f, body, msg) {
  const card = b.closest('.mod-card'), lock = on => card.querySelectorAll('button').forEach(x => { x.disabled = on; });
  lock(true);
  try { await cmRpc(f, body); toast(msg); await cmAfterMod(); } catch (e) { lock(false); toast(rvMsg(e)); }
}
const rvAnswer = k => ({ p_code: ($(`#rv-code-${k}`) || {}).value || 'autre', p_answer: (($(`#rv-ans-${k}`) || {}).value || '').trim() || null });

/* ---------- suppression d'un compte par un admin ----------
   Depuis une carte de la modération, pour un compte qui enfreint les règles. Un modérateur ne voit pas ce bouton, et la base refuse. */
function admKillHTML(uid, name, ctx) {
  if (!ADMIN.ok || !RV.on || !uid || uid === (ACC.s || {}).uid) return '';
  const who = name && name !== 'Membre' ? `le compte de ${esc(name)}` : 'ce compte', at = l => l.replace('data-id', `data-ctx="${ctx}" data-id`);
  if (UI.admKill !== ctx) return `<div class="row-btns">${at(cmBtn('rv-kill-open', uid, `Supprimer ${who}`, 'ghost danger'))}</div>`;
  return `<div class="rv-form"><p><b>Supprimer ${who}</b></p>
    <p>Tout ce que ce compte a enregistré en ligne est effacé, ses avis publiés compris. C'est définitif.</p>
    <label class="field" for="adm-why"><span>Motif, envoyé à la personne par e-mail</span><textarea id="adm-why" rows="3" maxlength="1000"></textarea></label>
    <label class="chk-line cm-ok" for="adm-recs"><input type="checkbox" id="adm-recs"> <span>Retirer aussi ses recettes publiées. Sinon, elles restent au catalogue sans nom.</span></label>${cmErrHTML}
    <div class="row-btns">${at(cmBtn('rv-kill', uid, 'Supprimer définitivement', 'danger'))}${cmBtn('rv-kill-cancel', uid, 'Annuler', 'ghost')}</div></div>`;
}
async function admKill(uid, b) {
  const why = ($('#adm-why').value || '').trim(), recs = $('#adm-recs').checked;
  if (why.length < 10) { cmErr('Indiquer un motif (10 caractères au moins).'); $('#adm-why').focus(); return; }
  const card = b.closest('.mod-card'); card.querySelectorAll('button').forEach(x => { x.disabled = true; });
  try {
    for (let i = 0; ; i++) {
      const j = await cmRpc('admin_delete_account', { p_user: uid, p_reason: why, p_recipes: recs });
      if (j && j.st === 'ok') {
        for (const p of j.photos || []) await cmDropPhoto(p);
        UI.admKill = null; toast(j.mail ? 'Compte supprimé, motif envoyé par e-mail' : "Compte supprimé. L'e-mail n'est pas parti : clé Brevo absente de la base"); break;
      }
      if (!j || j.st !== 'photos' || !Array.isArray(j.names) || !j.names.length || i > 20) throw new Error('réponse inattendue');
      // Un fichier ne s'efface pas par SQL : les photos du compte partent par l'API Storage, par paquets de 1 000 au plus.
      const gone = await (await accFetch('storage/v1/object/user-photos', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: j.names }) })).json();
      if (!Array.isArray(gone) || !gone.length) throw new Error('photos impossibles à effacer');
    }
    RV.lists = {}; await cmAfterMod(); rvRefresh();
  } catch (e) { card.querySelectorAll('button').forEach(x => { x.disabled = false; }); cmErr(rvMsg(e)); }
}

/* ---------- actions ---------- */
async function rvAct(a, b) {
  const id = b.dataset.id, draw = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
  switch (a) {
    case 'rv-see': { const el = $('#rv-sec'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; }
    case 'rv-all': openReviews(id); return true;
    case 'rv-next': b.disabled = true; await rvNext(id); return true;
    case 'rv-report': UI.rvReport = +id; openReviews(sheetState.id, true); { const f = $('#rv-rep-why'); if (f) f.focus({ preventScroll: true }); } return true;
    case 'rv-report-cancel': UI.rvReport = null; openReviews(sheetState.id, true); return true;
    case 'rv-report-send': {
      b.disabled = true;
      try {
        const j = await cmRpc('review_report', { p_review: +id, p_reason: $('#rv-rep-why').value, p_note: $('#rv-rep-note').value.trim() || null });
        UI.rvReport = null; toast(j && j.hidden ? "Signalement envoyé : l'avis est masqué en attendant la modération" : 'Signalement envoyé, merci');
        const key = rvKey(S.recipes.find(x => x.id === sheetState.id));
        if (j && j.hidden) { RV.full[key].rows = RV.full[key].rows.filter(x => x.id !== +id); rvForget(key, 1); }
        openReviews(sheetState.id, true);
      } catch (e) { b.disabled = false; cmErr(rvMsg(e)); }
      return true;
    }
    case 'rv-open': UI.rvPub = id; UI.rvOff = null; rvPaintMine(id); return true;
    case 'rv-cancel': UI.rvPub = UI.rvOff = null; rvPaintMine(id); return true;
    case 'rv-send': await rvSend(id, b); return true;
    case 'rv-off': await rvOff(id, b); return true;
    case 'rv-dec': {
      const ok = b.dataset.v === 'accept', an = rvAnswer('q' + id);
      await rvModDo(b, 'review_decide', { p_id: +id, p_decision: b.dataset.v, p_code: ok ? null : an.p_code, p_answer: an.p_answer }, ok ? 'Avis publié' : 'Avis refusé'); rvRefresh(); return true;
    }
    case 'rv-mod': {
      const v = b.dataset.v;
      await rvModDo(b, 'review_moderate', { p_review: +id, p_action: v, ...(v === 'remove' ? rvAnswer('f' + id) : {}) }, { hide: 'Avis masqué', show: 'Avis réaffiché, signalements classés', close: 'Signalements classés', remove: 'Avis retiré' }[v]); rvRefresh(); return true;
    }
    case 'rv-kill-open': UI.admKill = b.dataset.ctx; draw(); { const f = $('#adm-why'); if (f) f.focus({ preventScroll: true }); } return true;
    case 'rv-kill-cancel': UI.admKill = null; draw(); return true;
    case 'rv-kill': await admKill(id, b); return true;
  }
  return false;
}
document.addEventListener('input', e => { if (e.target && ['rv-rep-note', 'adm-why'].includes(e.target.id)) cmErr(''); });
