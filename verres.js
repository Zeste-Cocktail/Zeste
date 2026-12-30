/* Zeste : dessin des verres, façon papier découpé. Chargé avant app.js ; aussi utilisé par scripts/pages/ (pages de recettes).
   Verres.dessin({ g, c, k, r, i, m, b, z }, fiche) rend un SVG : g verre ou flacon (préparation maison), c couleur (#rrggbb, déjà vérifiée), k garniture, r bord, i glace, m mousse (1) ou crème ('creme'), b bulles, z ce qui infuse.
   fiche : grand rond derrière le verre et ombre au sol, pour la recette ouverte (trop chargé dans une liste).
   Deux couleurs viennent du CSS (thème clair ou sombre) : --gl, le verre, et --gs, le fond opaque posé sous le verre sur une fiche. */
const Verres = (() => {
const VG = {
  'Highball': { g: 'M35 24H85L81.5 134Q81.3 140 75.5 140H44.5Q38.7 140 38.5 134Z', a: 1.8, y0: 24, s: [.86, .945], top: 42, bot: 132, rim: [35, 85, 24], cube: 17 },
  'Coupe': { g: 'M17 44H103Q101 88 60 90Q19 88 17 44Z', a: 2.6, y0: 44, s: [.93, .93], top: 54, bot: 87, stem: 88, rim: [17, 103, 44], cube: 13 },
  'Martini': { g: 'M14 42H106L62.5 90Q60 92.5 57.5 90Z', a: 42, y0: 42, s: [.9, .93], top: 51, bot: 88, stem: 90, rim: [14, 106, 42], cube: 13 },
  'Old fashioned': { g: 'M23 74H97L92.5 133Q92 140 85 140H35Q28 140 27.5 133Z', a: 4.4, y0: 74, s: [.91, .87], top: 87, bot: 131, rim: [23, 97, 74], cube: 25 },
  'Verre à vin': { g: 'M31 26Q22 86 60 92Q98 86 89 26Z', a: -7, y0: 26, s: [.91, .955], top: 50, bot: 89, stem: 90, rim: [31, 89, 26], cube: 17 },
  'Flûte': { g: 'M45 12Q38 84 60 96Q82 84 75 12Z', a: -5, y0: 12, s: [.8, .965], top: 27, bot: 93, stem: 94, rim: [45, 75, 12], cube: 11 },
  'Hurricane': { g: 'M33 16Q26 48 40 68Q47 80 42 98Q38 116 52 118H68Q82 116 78 98Q73 80 80 68Q94 48 87 16Z', a: -9, y0: 16, s: [.88, .965], top: 32, bot: 114, stem: 116, rim: [33, 87, 16], cube: 16 },
  'Irish coffee': { g: 'M33 24L38 96Q40 109 53 111H67Q80 109 82 96L87 24Z', a: 4, y0: 24, s: [.87, .955], top: 38, bot: 107, stem: 109, handle: ['M84 42H92Q106 42 105 58Q104 78 82 82', 7], rim: [33, 87, 24], cube: 15 },
  'Shooter': { g: 'M41 76H79L75 134Q74.5 140 69 140H51Q45.5 140 45 134Z', a: 4, y0: 76, s: [.84, .82], top: 87, bot: 128, rim: [41, 79, 76], cube: 12 },
  'Mug cuivre': { g: 'M27 58H93L88 133Q87.5 140 80 140H40Q32.5 140 32 133Z', a: 3.8, mat: '#C9764A', top: 58, open: 8, handle: ['M89 72H98Q110 72 109 88Q108 114 87 114', 7], rim: [27, 93, 58], cube: 17 },
  'Timbale': { g: 'M28 54H92L84 134Q83.5 140 78 140H42Q36.5 140 36 134Z', a: 5.7, mat: '#B9BEC6', top: 54, open: 7.5, band: 1, rim: [28, 92, 54], cube: 16 },
  'Tasse': { g: 'M22 78H98Q97 126 74 134H46Q23 126 22 78Z', a: 1.2, mat: '#FBF7F2', top: 78, open: 8.5, handle: ['M95 88H100Q113 89 110 102Q106 116 90 116', 6], sauc: 1, rim: [22, 98, 78], cube: 14 },
  'Grand contenant': { g: 'M48 10V38Q22 52 22 94Q22 140 60 140Q98 140 98 94Q98 52 72 38V10Z', y0: 10, s: [.91, .965], top: 62, bot: 136, rim: [48, 72, 10], ice: [30, 90], cube: 19 },
  /* Flacons des préparations maison : `cap`, bouchon et étiquette ; `up`, sa hauteur au-dessus du goulot ; `hw`, demi-largeur. */
  'Bouteille': { g: 'M50 36H70V52Q70 59 79 65Q87 70 87 80V131Q87 140 78 140H42Q33 140 33 131V80Q33 70 41 65Q50 59 50 52Z', y0: 36, s: [.89, .955], top: 72, bot: 132, rim: [50, 70, 36], hw: 32, up: 16, cap: '<path d="M49.5 31L46.5 47M70.5 31L73.5 47M46 47.5H74" fill="none" stroke="#8D848A" stroke-width="1.8" stroke-linecap="round"/><path d="M50 32H70V37H50Z" fill="#8A2F6E"/><path d="M48 32V28Q48 21 55 21H65Q72 21 72 28V32Z" fill="#FBF7F2"/><path d="M61 21H65Q72 21 72 28V37H70L61 37Z" fill="#2A0D20" opacity=".15"/>' },
  'Flacon': { g: 'M52 34H68V54Q68 60 75 64Q81 68 81 76V131Q81 140 72 140H48Q39 140 39 131V76Q39 68 45 64Q52 60 52 54Z', y0: 34, s: [.87, .955], top: 62, bot: 132, rim: [52, 68, 34], hw: 27, up: 13, cap: '<path d="M52.5 22H67.5L66 40H54Z" fill="#C89A63"/><path d="M61 22H67.5L66 40H61Z" fill="#2A0D20" opacity=".18"/>' },
  'Carafe': { g: 'M51 46H69V62Q69 70 80 77Q95 87 95 108Q95 140 66 140H54Q25 140 25 108Q25 87 40 77Q51 70 51 62Z', y0: 46, s: [.9, .95], top: 82, bot: 132, rim: [51, 69, 46], hw: 38, up: 26, cap: '<path d="M53 40H67L66 53H54Z" fill="#C89A63"/><circle cx="60" cy="31" r="10.5" fill="#C89A63"/><path d="M61 20.6A10.5 10.5 0 0 1 66.5 40H67L66 53H61Z" fill="#2A0D20" opacity=".18"/>' },
  'Bocal': { g: 'M34 60H86Q93 64 93 72V130Q93 140 83 140H37Q27 140 27 130V72Q27 64 34 60Z', y0: 60, s: [.91, .945], top: 70, bot: 132, rim: [34, 86, 60], hw: 36, up: 14, cap: '<path d="M32 50Q32 46 36 46H84Q88 46 88 50V61H32Z" fill="#8A2F6E"/><path d="M65 46H84Q88 46 88 50V61H64Z" fill="#2A0D20" opacity=".2"/><path d="M32 55.5H88" stroke="#fff" stroke-opacity=".25" stroke-width="1.6"/>' }
};
/* Ce qui infuse dans un flacon : gousse de vanille, ruban de zeste ou brin d'herbe. */
const VINF = {
  gousse: '<path d="M52 128Q49 96 57 74M65 130Q71 102 63 80" fill="none" stroke="#3A2114" stroke-width="3.2" stroke-linecap="round"/>',
  zeste: '<path d="M50 80C62 74 72 84 62 92C50 100 50 108 62 112C72 116 68 126 56 128" fill="none" stroke="#E9BE1C" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  herbe: '<path d="M60 130Q57 104 61 78" fill="none" stroke="#3F7A34" stroke-width="2.2" stroke-linecap="round"/><path d="M59 118q-9 -2 -11 -10q9 0 11 10ZM59 108q9 -3 10 -11q-9 1 -10 11ZM59 96q-8 -2 -9 -9q8 0 9 9Z" fill="#4F9C42"/>'
};
const VF = { lime: ['#5E9E2F', '#B5D967', '#F2F7DC'], lemon: ['#E9BE1C', '#FBE36A', '#FFFBE3'], orange: ['#E9781A', '#F9A93F', '#FFEBC8'], grapefruit: ['#F08A5B', '#F2766B', '#FFE6D8'] };
let vId = 0;
const r1 = n => +n.toFixed(1);
const vRnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const vHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const vMix = (a, b, t) => '#' + vHex(a).map((v, i) => Math.round(v * (1 - t) + vHex(b)[i] * t).toString(16).padStart(2, '0')).join('');
const vLum = h => { const [r, g, b] = vHex(h); return (.299 * r + .587 * g + .114 * b) / 255; };
const vDry = h => vMix(vMix(h, '#7A4218', .3), '#F2B25C', .22);
/* ---------- garnitures ---------- */
function vWheel(x, y, r, [rind, flesh, pith], n) {
  let s = `<circle cx="${x}" cy="${y}" r="${r}" fill="${rind}"/><circle cx="${x}" cy="${y}" r="${r * .86}" fill="${pith}"/>`;
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n + .2, b = a + 2 * Math.PI / n - .17, R = r * .75, m = (a + b) / 2, p = (t, k) => (x + Math.cos(t) * k).toFixed(1) + ' ' + (y + Math.sin(t) * k).toFixed(1);
    s += `<path d="M${p(m, r * .12)}L${p(a, R)}A${R} ${R} 0 0 1 ${p(b, R)}Z" fill="${flesh}" stroke="${flesh}" stroke-width="1" stroke-linejoin="round"/>`; }
  return s + `<path d="M${x} ${y - r}A${r} ${r} 0 0 1 ${x} ${y + r}Z" fill="#2A0D20" opacity=".1"/>`;
}
const vLeaf = (x, y, l, w, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0C${-w} ${-l * .3} ${-w * .8} ${-l * .8} 0 ${-l}Z" fill="#6DB24A"/><path d="M0 0C${w} ${-l * .3} ${w * .8} ${-l * .8} 0 ${-l}Z" fill="#3F8A3A"/></g>`;
/* Garniture fendue, à cheval sur le bord : la paroi (inclinée de G.a degrés) passe dans la fente, longue de `cut` vers le bas depuis le centre.
   Le dessin entier va derrière la paroi ; seule sa moitié extérieure repasse devant. Sans paroi (vignette du formulaire), il reste entier. */
function vPerch(s, G, dy, cut, id, lean = -7) {
  const [, x2, y] = G.rim, at = `<g transform="translate(${x2 - 1} ${y}) rotate(${G.a || 0}) translate(0 ${dy})">`;
  if (G.flat) return [at + s + '</g>', ''];
  if (G.a > 14) s = `<g transform="rotate(${lean - G.a})">${s}</g>`; // verre à martini, très évasé : la garniture reste presque droite, penchée de `lean`
  const wall = `<path d="M-1.3 ${r1(-dy)}H1.3V${cut}H-1.3Z" fill="${G.mat ? vMix(G.mat, '#2A0D20', .12) : '#fff'}"${G.mat ? '' : ' opacity=".8"'}/>`;
  return [at + s + '</g>', at + `<clipPath id="${id}w"><path d="M0 -60H60V60H0Z"/></clipPath><g clip-path="url(#${id}w)">${s}</g>${wall}</g>`];
}
function vGarn(k, G, id) {
  if (!k) return ['', ''];
  const [x1, x2, y] = G.rim, cx = 60, top = G.top, open = G.open ? 0 : 1;
  const [cut, fruit, dry] = k.split('-'), F = (VF[fruit] || VF.lime).map(c => dry ? vDry(c) : c), big = fruit === 'grapefruit' ? 17 : fruit === 'orange' ? 16 : 14;
  const X = x2 - 3;
  if (cut === 'wheel') return vPerch(vWheel(0, 0, big, F, fruit === 'lime' ? 8 : 9), G, 0, big, id);
  /* Quartier : l'écorce en haut, la chair fendue sur le bord. */
  if (cut === 'wedge') return vPerch(`<g transform="rotate(9)"><path d="M-17 0A17 17 0 0 1 17 0Z" fill="${F[0]}"/><path d="M-14.3 0A14.3 14.3 0 0 1 14.3 0Z" fill="${F[2]}"/>${[[-12, -1, -9.5, -6.5, -2.2, -1], [-8, -7.8, -1, -11.8, -.6, -2], [1, -11.8, 8, -7.8, .8, -2], [9.5, -6.5, 12, -1, 2.4, -1]].map(p => `<path d="M${p[0]} ${p[1]}L${p[2]} ${p[3]}L${p[4]} ${p[5]}Z" fill="${F[1]}" stroke="${F[1]}" stroke-width="1.3" stroke-linejoin="round"/>`).join('')}<path d="M2 0H17A17 17 0 0 0 4 -16.6Z" fill="#2A0D20" opacity=".1"/></g>`, G, 7, 0, id);
  if (cut === 'zest') return vPerch(`<path d="M-6 9C-9 -8 11 -16 13 -4C14 5 0 3 4 15C6 23 15 21 14 29" fill="none" stroke="${F[0]}" stroke-width="7.5" stroke-linecap="round"/><path d="M12.6 -1C11 5 0 3 4 15" fill="none" stroke="${F[2]}" stroke-width="7.5"/>`, G, 1, 0, id, 14);
  switch (k) {
    case 'cherry': return vPerch(`<path d="M0 -5C0 -16 6 -24 14 -26" fill="none" stroke="#5B3A1E" stroke-width="2.2" stroke-linecap="round"/><circle r="8.5" fill="#C31C35"/><path d="M1 -8.5A8.5 8.5 0 0 1 1 8.5Q5 0 1 -8.5Z" fill="#7E0F25"/><path d="M-5 -2Q-4.5 -5.5 -1.5 -6" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.9" stroke-linecap="round"/>`, G, 0, 8.5, id);
    case 'mint': { const x = open ? X - 9 : cx + 8, q = open ? y + 6 : y - 10; return [`<path d="M${x} ${q + 16}V${q - 8}" stroke="#3F7A34" stroke-width="2.4" stroke-linecap="round"/>` + vLeaf(x, q, 17, 7, -78) + vLeaf(x, q, 17, 7, 78) + vLeaf(x, q - 3, 19, 8, -38) + vLeaf(x, q - 3, 19, 8, 38) + vLeaf(x, q - 6, 21, 8.5, 0), '']; }
    case 'coffee': return ['', [[-10, 1, -18], [0, -.8, 12], [10, 1, 32]].map(([d, e, a]) => `<g transform="translate(${cx + d} ${top + e + (open ? 1 : 0)}) rotate(${a})"><ellipse rx="4.8" ry="3" fill="#4A2A15"/><path d="M-4.5 .3Q0 -1.7 4.5 .3" fill="none" stroke="#A87A4E" stroke-width="1"/></g>`).join('')];
    case 'olive': return ['', `<g transform="translate(${cx + 5} ${top + 7}) rotate(-28)"><path d="M-26 0H42" stroke="#C9A46A" stroke-width="2.2" stroke-linecap="round"/><circle cx="42" r="2.8" fill="#8A2F6E"/>${[-9, 8].map(d => `<ellipse cx="${d}" rx="7.5" ry="5.8" fill="#93A83C"/><path d="M${d - 7.5} 0A7.5 5.8 0 0 0 ${d + 7.5} 0Z" fill="#64782A"/><circle cx="${d + 5.5}" r="2.1" fill="#D43A2C"/>`).join('')}</g>`];
    case 'berry': return vPerch([[-5, 0], [5, 0], [0, 1.5], [-2.7, -5], [2.7, -5], [-3, 6], [3, 6], [0, 10]].map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="3.9" fill="${a > 0 ? '#4A1434' : i % 2 ? '#7A2652' : '#682049'}"/>`).join('') + '<path d="M0 -6q-7 1 -9 -4q6 -1 9 1q3 -4 9 -3q-2 6 -9 6Z" fill="#4E8F3E"/>', G, -1, 13, id);
    case 'pineapple': { const low = y < 34 ? 8 : 0, lk = low ? .6 : 1, R = 30, h = .56, P = (r, a) => (Math.sin(a) * r).toFixed(1) + ' ' + (-Math.cos(a) * r).toFixed(1), arc = (r, a, b) => `A${r} ${r} 0 0 ${b > a ? 1 : 0} ${P(r, b)}`;
      return vPerch('<g transform="rotate(7)">' + [[-40, 17], [38, 17], [-14, 23], [15, 22]].map(([a, l], i) => `<path d="M-3 -26Q${-3.6} ${-27 - l * lk * .6} ${a / 14} ${-27 - l * lk}Q3.8 ${-27 - l * lk * .5} 3 -26Z" transform="rotate(${a} 0 -24)" fill="${['#3F8A3A', '#2F7434', '#6DB24A', '#4F9C42'][i]}"/>`).join('') +
        `<path d="M${P(7, -h)}L${P(R, -h)}${arc(R, -h, h)}L${P(7, h)}${arc(7, h, -h)}Z" fill="#9A6428"/>${[-.42, -.14, .14, .42].map(a => `<path d="M0 -1.9L2.6 0L0 1.9L-2.6 0Z" transform="translate(${P(R - 1.9, a)}) rotate(${a * 57})" fill="#D9A544"/>`).join('')}<path d="M${P(7, -h)}L${P(R - 4, -h)}${arc(R - 4, -h, h)}L${P(7, h)}${arc(7, h, -h)}Z" fill="#F9D34C"/><path d="M${P(7, .08)}L${P(R - 4, .08)}${arc(R - 4, .08, h)}L${P(7, h)}${arc(7, h, .08)}Z" fill="#EDB92F"/>${[-.36, -.12, .13, .37].map((a, i) => `<path d="M${P(11, a)}L${P(i % 2 ? 20 : 22, a)}" stroke="#FFF0B0" stroke-width="1.7" stroke-linecap="round"/>`).join('')}</g>`, G, 12 + low, -7, id); }
    case 'celery': { const tuft = (a, b, k, r) => `<g transform="translate(${a} ${b}) rotate(${r}) scale(${k})"><path d="M0 2L-3 -3L-10 -3L-8 -8L-13 -12L-7.5 -13.5L-8 -20L-3 -17.5L0 -24Z" fill="#6DB24A"/><path d="M0 2L3 -3L10 -3L8 -8L13 -12L7.5 -13.5L8 -20L3 -17.5L0 -24Z" fill="#3F8A3A"/></g>`, x = open ? X - 13 : cx + 12, b = open ? Math.min(G.bot - 6, y + 74) - y : 12;
      return [`<g transform="translate(${x} ${y + 4}) rotate(${open ? 9 : 6})"><path d="M-3 -10L-9 -22M3 -10L9 -21" stroke="#93C062" stroke-width="3.4" stroke-linecap="round"/>${tuft(-10, -21, .62, -32)}${tuft(10, -20, .62, 34)}<path d="M-6.5 ${b}C-6 ${b * .5} -5.5 6 -3.6 -22H3.6C5.5 6 6 ${b * .5} 6.5 ${b}Q0 ${b + 3} -6.5 ${b}Z" fill="#C4E29A"/><path d="M1.5 ${b + 1.5}C1.5 ${b * .5} 1.5 6 1 -22H3.6C5.5 6 6 ${b * .5} 6.5 ${b}Q4 ${b + 1.5} 1.5 ${b + 1.5}Z" fill="#93C062"/><path d="M-3.3 ${b}C-3 ${b * .5} -2.6 6 -1.8 -16" fill="none" stroke="#9CCB6A" stroke-width="1.3"/>${tuft(0, -20, .82, 0)}</g>`, '']; }
  }
  return ['', ''];
}
/* ---------- glace ---------- */
/* Position des glaçons [taille, [x, y, angle]…], calculée une fois avec un moteur physique : ils flottent, se calent contre le verre et ne se chevauchent pas. */
const VICE = {"Highball":{"glacons":[20,[51.8,60.3,-25],[67.9,47.2,-31],[51.3,90.3,-11],[69.5,76.4,-5],[51.7,110.8,-8]],"peu":[20,[51.6,59.1,-23],[70.1,46.3,-5]]},"Verre à vin":{"glacons":[21,[45.7,57.7,-29],[76.6,54.5,7],[59.8,73.9,-31]],"peu":[20,[53.5,56.7,14],[75.7,54.3,-9]]},"Hurricane":{"glacons":[19,[46.2,36,-1],[71,37.8,-14],[58.6,81.5,33],[66.5,60.4,-29],[57,103.4,7]],"peu":[20,[44.7,36.2,2],[66.6,37.1,18]]},"Grand contenant":{"glacons":[19,[50.5,66.5,-24],[80.2,67.7,-11],[64,82,-18],[84.8,87.5,0],[59.3,104.7,30],[80.4,112.1,32],[36.5,85.4,17],[61.9,126.3,-2],[37.3,107,-10]],"peu":[19,[41.8,65.8,9],[63.2,65.4,16],[35.8,84.1,9]]},"Old fashioned":{"petits":[20,[46.4,92,-10],[68.3,90.4,5],[53.9,110.9,-10],[78.2,110.8,-21]],"peu":[22,[42.9,92.5,9],[66.1,92.8,16]]},"Coupe":{"glacons":[19,[47.1,57,-9],[78.4,57.3,8]],"peu":[19,[51.9,57.2,9]]},"Martini":{"glacons":[17,[45.7,52.6,-1],[70,55.1,-21]],"peu":[17,[56.9,53,-14]]},"Irish coffee":{"glacons":[19,[50.3,47.1,-39],[71.9,42.7,-5],[52.1,68.9,-8],[71.3,62.2,0]],"peu":[19,[49.6,46.4,-27],[70.4,42.3,-6]]},"Flûte":{"glacons":[15,[55.7,46.3,-22],[65.3,29.2,-6],[57.4,64.5,20]],"peu":[15,[54.9,29.2,12]]},"Shooter":{"glacons":[18,[62.2,89.2,-12]],"peu":[18,[62.2,89.2,-12]]}};
/* Un old fashioned se sert sur un seul gros glaçon, sauf « petits » ou « pilee ». */
VICE['Old fashioned'].glacons = [40, [57, 102, -7]];
VICE['Mug cuivre'] = { glacons: [17, [43, 58, -10], [62, 54, 9], [80, 58, -5]], peu: [17, [48, 57, -12], [70, 57, 8]] };
VICE['Timbale'] = { glacons: [15, [45, 54, -10], [62, 50, 9], [78, 54, -6]], peu: [16, [50, 53, -12], [70, 53, 8]] };
VICE['Tasse'] = { glacons: [14, [45, 78, -10], [62, 76, 9], [78, 78, -6]], peu: [14, [50, 78, -12], [68, 78, 8]] };
const vCube = (x, y, s, r) => { const h = s / 2, k = s * .12, f = s * .2; return `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="${-h}" y="${-h}" width="${s}" height="${s}" rx="${k}" fill="#fff" opacity=".4"/><path d="M${-h} ${h - k}V${-h + k}Q${-h} ${-h} ${-h + k} ${-h}H${h - k}Q${h} ${-h} ${h - .3 * k} ${-h + .3 * k}L${h - f} ${-h + f}H${-h + f}V${h - f}L${-h + .3 * k} ${h - .3 * k}Q${-h} ${h} ${-h} ${h - k}Z" fill="#fff" opacity=".42"/><path d="M${h - .3 * k} ${-h + .3 * k}Q${h} ${-h} ${h} ${-h + k}V${h - k}Q${h} ${h} ${h - k} ${h}H${-h + k}Q${-h} ${h} ${-h + .3 * k} ${h - .3 * k}L${-h + f} ${h - f}H${h - f}V${-h + f}Z" fill="#2A0D20" opacity=".07"/></g>`; };
/* Glace pilée : une mosaïque d'éclats anguleux, serrés les uns contre les autres. Dans un gobelet opaque, elle forme un dôme. */
function vCrush(G) {
  const [x1, x2] = G.ice || G.rim, rnd = vRnd(4177), op = G.open, R = (x2 - x1) / 2 - 4, st = op ? 9.5 : 10.5, y0 = G.top - (op ? 15 : 5), y1 = op ? G.top + 6 : G.bot + 4, nx = Math.ceil((x2 - x1) / st) + 2, ny = Math.ceil((y1 - y0) / st) + 1;
  const dome = x => G.top - 14 * (1 - ((x - 60) / R) ** 2), pt = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => { const x = x1 - st + (i + (j % 2) * .5 + (rnd() - .5) * .62) * st, y = y0 + (j + (rnd() - .5) * .62) * st; return op ? [Math.max(60 - R, Math.min(60 + R, x)), Math.max(dome(x), y)] : [x, j ? y : y0 + (rnd() - .3) * 5]; }));
  /* Un seul tracé par teinte : une centaine d'éclats, quatre éléments dans la page. */
  const tone = ['', '', '', ''], cell = q => { const mx = q.reduce((a, p) => a + p[0], 0) / q.length, my = q.reduce((a, p) => a + p[1], 0) / q.length, w = rnd() * 4 | 0; if (op && Math.abs(mx - 60) > R - 1) return;
    tone[w] += `M${q.map(p => r1(mx + (p[0] - mx) * .9) + ' ' + r1(my + (p[1] - my) * .9)).join('L')}Z`; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = pt[j][i], b = pt[j][i + 1], c = pt[j + 1][i + 1], d = pt[j + 1][i], w = rnd(); if (w < .28) { cell([a, b, c]); cell([a, c, d]); } else if (w < .5) { cell([a, b, d]); cell([b, c, d]); } else cell([a, b, c, d]); }
  return (op ? `<path d="M${60 - R} ${G.top + 6}V${G.top}Q60 ${G.top - 28} ${60 + R} ${G.top}V${G.top + 6}Z" fill="#C3CED9"/>` : `<rect x="0" y="${G.top}" width="120" height="110" fill="#fff" opacity=".16"/>`)
    + tone.map((d, i) => `<path d="${d}" fill="${op ? ['#FFFFFF', '#F6F9FB', '#EBF0F4', '#DFE6ED'][i] : '#fff'}"${op ? '' : ` opacity="${[.22, .34, .46, .6][i]}"`}/>`).join('');
}
function vIce(kind, g) {
  const G = VG[g];
  if (!kind || kind === 'sans') return '';
  if (kind === 'pilee') return vCrush(G);
  const t = VICE[g], l = kind === 'peu' ? t.peu : kind === 'petits' && t.petits || t.glacons;
  return l.slice(1).map(c => vCube(c[0], c[1], l[0], c[2])).join('');
}
/* ---------- bord ---------- */
function vRim(kind, G) {
  if (!kind) return '';
  const [x1, x2, y] = G.rim, half = /moitie/.test(kind), col = /^sel/.test(kind) ? ['#FFFFFF', '#E4E0E6', '#CFC8D2'] : /^sucre/.test(kind) ? ['#FFF3CF', '#F7DD9A', '#E2BE6E'] : ['#D9A066', '#B97A41', '#8E5426'], rnd = vRnd(77), e = half ? (x1 + x2) / 2 : x2;
  let o = `<path d="M${x1 - 1.5} ${y - 1}H${e + (half ? 0 : 1.5)}L${e + (half ? 0 : .8)} ${y + 5}H${x1 - .5}Z" fill="${col[1]}"/>`;
  const g = ['', '', ''];
  for (let x = x1 - 1; x < e + 1; x += 2.1) for (let j = 0; j < 3; j++) { const s = .9 + rnd() * .9, X = x + rnd() * 2, Y = y - 1.6 + j * 2.9 + rnd() * 1.6, t = rnd() * 1.57, a = Math.cos(t) * s, b = Math.sin(t) * s; g[j === 2 ? 2 : (rnd() * 2.3) | 0] += `M${r1(X + a)} ${r1(Y + b)}L${r1(X - b)} ${r1(Y + a)}L${r1(X - a)} ${r1(Y - b)}L${r1(X + b)} ${r1(Y - a)}Z`; }
  return o + g.map((d, i) => `<path d="${d}" fill="${col[i]}"/>`).join('');
}
/* ---------- le verre ---------- */
/* Cadrage : la vue suit le haut du verre et de sa garniture, pour que le dessin remplisse son cadre. Les verres bas restent un peu plus petits
   que les grands (part `KEEP` de l'écart), davantage dans une liste, où ils sont côte à côte, que sur une fiche. */
const KEEP = [.38, .2];
function vTop(o, G) {
  const y = G.rim[2], k = String(o.k || ''), cut = k.split('-')[0], up = { wheel: 20, wedge: 13, zest: 16, cherry: 29, mint: G.open ? 38 : 22, pineapple: y < 34 ? 24 : 40, celery: 40, olive: 4, berry: 11 };
  return y - Math.max(G.up || 0, o.r ? 5 : 1, G.open && o.i && o.i !== 'sans' ? 15 : 0, Object.hasOwn(up, cut) ? up[cut] : 0);
}
function verre(o, fiche) {
  const own = (t, k) => Object.hasOwn(t, k), g = own(VG, o.g) ? o.g : 'Coupe', G = VG[g], id = 'v' + vId++, c = o.c, light = vLum(c) > .8, dk = '#2A0D20', [x1, x2, y] = G.rim, W = x2 - x1, b = G.stem;
  const t = vTop(o, G), vy = t - (t + 14) * KEEP[fiche ? 1 : 0] - 5, R = Math.min(57, (138 - vy - 1) / 2), hw = fiche || G.handle || o.k === 'olive' ? 60.5 : Math.min(60.5, (G.hw || (G.ice ? 38 : W / 2)) + (o.k ? 25 : 14));
  const [back, front] = vGarn(o.k, G, id), q = [], glass = 'fill="var(--gl)"', solid = p => fiche ? `<path d="${p}" fill="var(--gs)"/>` : '';
  /* Fiche ouverte : un grand rond derrière le verre, qui est opaque devant lui, et une ombre couchée au sol. */
  if (fiche) q.push(`<circle class="halo" cx="62" cy="${r1(138 - R)}" r="${r1(R)}" fill="${vFond(c)}" opacity=".42"/>`, b || G.sauc || G.ice ? `<path d="M${G.sauc ? 30 : 42} 140H${G.sauc ? 92 : 84}L${G.sauc ? 124 : 118} 147.5Q${G.sauc ? 96 : 84} 150 ${G.sauc ? 64 : 58} 147Z" fill="${dk}" opacity=".2"/>` : `<path d="${G.g}" transform="matrix(1 0 -.32 -.075 44.8 150.5)" fill="${dk}" opacity=".2"/>`);
  else q.push(`<path d="M${b ? 42 : G.sauc ? 30 : 60 - W * .3} 140H${b ? 88 : 74 + W * .5}L${b ? 80 : 62 + W * .5} 145.5H${b ? 38 : G.sauc ? 26 : 60 - W * .34}Z" fill="${dk}" opacity=".18"/>`);
  if (G.handle) { const h = (col, op) => `<path d="${G.handle[0]}" fill="none" stroke="${col}" stroke-width="${G.handle[1]}"${op ? ` stroke-opacity="${op}"` : ''}/>`; q.push(G.mat ? h(G.mat) + h(dk, .22) : (fiche ? h('var(--gs)') : '') + h('var(--gl)')); }
  if (b) { const f = b > 104 ? 132 : 129, p = `M57.3 ${b - 1}H62.7L63.2 ${f}Q64 134 84 137V140H36V137Q56 134 56.8 ${f}Z`; q.push(solid(p), `<path d="${p}" ${glass}/><path d="M60 ${b - 1}H62.7L63.2 ${f}Q64 134 84 137V140H60Z" fill="${dk}" opacity=".13"/>`); }
  if (G.sauc) q.push(`<path d="M18 133H102Q98 141 86 141H34Q22 141 18 133Z" fill="#EFE7DF"/><path d="M60 133H102Q98 141 86 141H60Z" fill="${dk}" opacity=".16"/>`);
  const creme = o.m === 'creme';
  if (!G.mat) {
    const ft = creme ? 13 : o.m ? Math.min(9, (G.bot - G.top) * .24) : 0, box = `x="0" y="${G.top}" width="120"`;
    q.push(`<defs><clipPath id="${id}g"><path d="${G.g}"/></clipPath><clipPath id="${id}l"><path d="${G.g}" transform="translate(${r1(60 * (1 - G.s[0]))} ${r1(G.y0 * (1 - G.s[1]))}) scale(${G.s})"/></clipPath></defs>`, solid(G.g), `<path d="${G.g}" ${glass}/>`, back,
      `<g clip-path="url(#${id}l)"><rect ${box} height="110" fill="${c}"/>`, light ? `<rect ${box} height="110" fill="${vMix(c, '#8A6A3A', .5)}" opacity=".16"/>` : '',
      ft ? `<rect ${box} height="${r1(ft)}" fill="${creme ? '#FBF1DF' : vMix(c, '#FFFFFF', .78)}"/>` : `<rect ${box} height="3" fill="#fff" opacity="${light ? .7 : .4}"/>`, vIce(o.i, g), own(VINF, o.z) ? VINF[o.z] : '');
    if (o.b) { const r = vRnd(23); q.push(Array.from({ length: Math.round(7 + W / 9) }, () => `<circle cx="${r1(60 + (r() - .5) * W * .72)}" cy="${r1(G.top + 6 + r() * (G.bot - G.top - 10))}" r="${r1(1 + r() * 1.3)}" fill="#fff" opacity=".62"/>`).join('')); }
    q.push(`</g><g clip-path="url(#${id}g)"><path d="M${r1(60 + W * .1)} 0H130V150H${r1(60 + W * .02)}Z" fill="${dk}" opacity="${light ? .13 : .17}"/><path d="${VH[g]}" fill="#fff" opacity=".42"/></g>`);
  } else {
    const op = G.open, m = G.mat, bd = `M${x1} ${y}A${W / 2} ${op} 0 0 0 ${x2} ${y}` + G.g.replace(/^M[\d.]+ [\d.]+H[\d.]+/, ''), ell = f => `<ellipse cx="60" cy="${y + 1.5}" rx="${W / 2 - 5}" ry="${op - 2.2}" fill="${f}"/>`;
    q.push(`<ellipse cx="60" cy="${y}" rx="${W / 2}" ry="${op}" fill="${vMix(m, dk, .35)}"/><clipPath id="${id}o"><path d="M0 0H120V${y}H${x2 - 3}A${W / 2 - 3} ${op - 1.5} 0 0 1 ${x1 + 3} ${y}H0Z"/></clipPath>${ell(creme ? '#FBF1DF' : o.m ? vMix(c, '#FFFFFF', .7) : c)}<g clip-path="url(#${id}o)">${back}${vIce(o.i, g)}</g>`,
      `<clipPath id="${id}b"><path d="${bd}"/></clipPath><path d="${bd}" fill="${m}"/><g clip-path="url(#${id}b)"><path d="M${r1(60 + W * .1)} 0H120V150H${r1(60 + W * .02)}Z" fill="${dk}" opacity=".18"/><path d="M${r1(60 - W * .36)} 0H${r1(60 - W * .26)}L${r1(60 - W * .2)} 150H${r1(60 - W * .27)}Z" fill="#fff" opacity=".4"/>${G.band ? `<path d="M0 ${y + 11}Q60 ${y + 22} 120 ${y + 11}V${y + 14}Q60 ${y + 25} 0 ${y + 14}Z" fill="#fff" opacity=".45"/>` : ''}</g>`);
  }
  q.push(vRim(o.r, G), front, G.cap || '');
  return `<svg class="glass" viewBox="${r1(63 - hw)} ${r1(vy)} ${r1(2 * hw)} ${r1(151 - vy)}" aria-hidden="true">${q.join('')}</svg>`;
}
/* Reflet : une bande claire qui suit le bord gauche. */
const VH = { 'Highball': 'M41 28H45.5L48 128H44.8Z', 'Coupe': 'M24 48H31Q34 70 46 80Q28 74 24 48Z', 'Martini': 'M25 46H33L56 78L54 80Z', 'Old fashioned': 'M31 78H36.5L39.5 130H35.5Z', 'Verre à vin': 'M37 30H42Q38 66 47 80Q33 70 37 30Z', 'Flûte': 'M49.5 16H52.5Q49.5 62 54 82Q47 70 49.5 16Z', 'Hurricane': 'M39 20H44Q40 46 50 64Q58 78 50 104Q53 82 46 70Q35 50 39 20Z', 'Irish coffee': 'M39 28H44L48 96Q46 98 44.5 94Z', 'Shooter': 'M46 80H49.5L52 130H49Z', 'Grand contenant': 'M52 12H55V40Q34 54 33 90Q31 100 28.5 94Q29 56 52 41Z',
  'Bouteille': 'M40 78Q41 72 46 69V128Q41 130 40 124Z', 'Flacon': 'M45 76Q45 71 49 68V130Q45 130 45 126Z', 'Carafe': 'M32 106Q32 92 44 83Q38 94 38 108Q38 122 44 130Q32 124 32 106Z', 'Bocal': 'M34 72Q34 66 40 65V128Q34 128 34 122Z' };
/* Fond sous le dessin : la couleur du cocktail, assombrie quand elle est très claire, pour que le verre s'en détache. */
const vFond = c => { const L = vLum(c); return L > .72 ? vMix(c, '#6E5A3C', Math.min(.62, (L - .72) * 2.6 + .12)) : c; };
/* Vignette d'une garniture seule (formulaire de recette). */
function vignette(k) {
  if (!k) return '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M19 41L41 19M30 14A16 16 0 1 1 30 46A16 16 0 1 1 30 14Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity=".45"/></svg>';
  const [a, b] = vGarn(k, { rim: [20, 80, 60], top: 74, bot: 120, flat: 1 });
  return `<svg viewBox="${k === 'olive' || k === 'coffee' ? '32 44 60 60' : '50 22 60 60'}" aria-hidden="true">${a}${b}</svg>`;
}
/* Dessin autonome (image à partager, aperçu d'une page) : les deux couleurs du CSS sont remplacées par leur valeur. */
const seul = (o, dark, attrs) => verre(o, true).replaceAll('var(--gl)', dark ? '#5B565A' : '#FBF9FA').replaceAll('var(--gs)', dark ? '#3A363A' : '#F3EFF1').replace('<svg class="glass"', `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}`);
return { dessin: verre, vignette, seul, fond: vFond };
})();
