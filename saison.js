/* ---------- Collections de saison et défi de janvier (1.1) ----------
   1. Une collection du catalogue a une rangée en haut de l'accueil pendant son mois, chaque année.
   2. Début janvier, à l'ouverture (jamais avant la fin de la présentation des nouveaux venus), une fenêtre propose le défi :
      un mois sans alcool. S'il est accepté, plus rien d'alcoolisé sur l'accueil jusqu'au 31 janvier ; le catalogue, la recherche
      et Mon bar restent complets. Il s'arrête, ou se reprend, sous la rangée de saison de l'accueil.
   La réponse (S.dry = { y: année, on }) reste sur l'appareil, jamais synchronisée : elle parle de la consommation de la personne. */

/* Rien si la collection manque au catalogue ou si aucune de ses recettes n'est sur l'appareil. Mois : 0 = janvier. */
const SEASON_COLLS = [{ id: 'janvier-sans-alcool', month: 0 }];
function seasonColl(now) {
  const s = SEASON_COLLS.find(x => x.month === now.getMonth());
  return (s && COLLECTIONS.find(c => c.id === s.id)) || null;
}

/* ---------- le défi ---------- */
const DRY_ASK_DAYS = 10; // proposé du 1er au 10 janvier
const dryMonth = () => new Date().getMonth() === 0;
const dryAnswer = () => { const d = realS().dry, y = new Date().getFullYear(); return isPlainObj(d) && d.y === y ? !!d.on : null; }; // null : pas de réponse cette année
const dryOn = () => dryMonth() && !partyLens() && dryAnswer() === true;
/* Ce que l'accueil peut montrer : tout, ou seulement le sans alcool pendant le défi. */
const homeRec = r => !dryOn() || isNA(r);
const homeIng = id => !dryOn() || !(S.ings[id] && +S.ings[id].abv);
const homeColl = c => !dryOn() || collRecipes(c).every(isNA);

/* Filtres du catalogue ouvert depuis l'accueil (« Tout voir », style, niveau) : sans alcool aussi, à retirer comme tout filtre. */
const homeFilter = () => ({ ...F_DEFAULT(), alc: UI.view === 'home' && dryOn() ? 'na' : '' });

function dryHTML() {
  return `<h2 class="intro-t" id="intro-t">Un janvier sans alcool ?</h2>
    <p>Le Dry January, ou Défi de janvier, propose de passer le mois sans boire d'alcool.</p>
    <p>Avec le défi, l'accueil de Zeste ne montre plus que des recettes sans alcool, jusqu'au 31 janvier. Le catalogue, la recherche et Mon bar restent complets. Le défi s'arrête à tout moment depuis l'accueil.</p>
    <p class="intro-warn">En cas de consommation quotidienne ou importante, un arrêt brutal peut être dangereux : en parler d'abord à un médecin, ou à Alcool Info Service au 0 980 980 930 (de 8 h à 23 h, appel anonyme et non surtaxé).</p>
    <p class="hint">Ce choix reste sur cet appareil.</p>
    <div class="intro-btns"><button type="button" class="btn primary" data-act="dry-yes">Relever le défi</button><button type="button" class="btn" data-act="dry-no">Non merci</button></div>`;
}
function drySet(on) {
  realS().dry = { y: new Date().getFullYear(), on };
  if (IN.step === 'dry') { IN.step = null; IN.only = false; introRender(); }
  save(); if (!sheetState && UI.view === 'home') render();
}
/* À l'ouverture et au retour dans l'appli. DRY.wait : la présentation a été vue depuis le lancement, la proposition attend le suivant. */
const DRY = { wait: false };
function dryAsk() {
  if (!S || introOff() || DRY.wait || IN.step || !introState().done || partyLens() || sheetState || UI.view !== 'home') return;
  if (!dryMonth() || new Date().getDate() > DRY_ASK_DAYS || dryAnswer() !== null) return;
  introOpen('dry', true);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') dryAsk(); });

/* Sous la rangée de saison : état du défi, et de quoi l'arrêter ou le relever plus tard. */
function dryNoteHTML() {
  if (!dryMonth() || partyLens()) return '';
  return dryOn()
    ? `<p class="hint dry-note">Défi de janvier en cours : pas d'alcool sur l'accueil jusqu'au 31. <button type="button" class="linkish" data-act="dry-no">Arrêter le défi</button></p>`
    : `<p class="hint dry-note">Défi de janvier : un accueil sans alcool jusqu'au 31. <button type="button" class="linkish" data-act="dry-open">Relever le défi</button></p>`;
}
function dryAct(a) {
  if (a === 'dry-open') introOpen('dry', true);
  else if (a === 'dry-yes') { drySet(true); toast('Défi relevé : accueil sans alcool jusqu\'au 31 janvier'); }
  else if (a === 'dry-no') { const was = dryOn(); drySet(false); if (was) toast('Défi arrêté : l\'accueil montre de nouveau toutes les recettes'); }
}
