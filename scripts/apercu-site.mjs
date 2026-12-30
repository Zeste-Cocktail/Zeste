// Image d'aperçu du site (icons/og.png, 1200 × 630), à refaire quand les dessins de verres.js changent.
// Les 14 cocktails sont ceux que permettent gin, rhum blanc et vodka avec citrons, sirop, eau gazeuse, tonic, orange, angostura,
// cola, ginger beer et menthe : à recompter si ces recettes changent.
// PLAYWRIGHT=/chemin/vers/node_modules/playwright node scripts/apercu-site.mjs
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), lire = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NOMS = ['Gin Rickey', 'Daiquiri', 'Cuba Libre', 'Moscow Mule', 'Screwdriver', 'Gin Fizz', 'Mojito', 'John Collins', 'Southside', 'Gin Sour', 'Pink Gin', 'Gin Tonic', 'Gin Gin Mule', 'Fitzgerald'];
const police = (nom, f) => `@font-face{font-family:${nom};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'fonts', f)).toString('base64')})}`;
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), c = await b.newContext({ viewport: { width: 1200, height: 630 }, serviceWorkers: 'block' });
/* L'appli, servie depuis le dépôt à une adresse fictive, avec le catalogue en ligne : ses fonctions dessinent les verres. */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
await c.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname.endsWith('.supabase.co') && r.request().method() === 'GET') return r.continue(); const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname), t = TYPES[path.extname(f)]; return u.hostname === 'zeste.test' && t && fs.existsSync(f) ? r.fulfill({ contentType: t, body: fs.readFileSync(f) }) : r.abort(); });
const p = await c.newPage(); await p.goto('http://zeste.test/'); await p.waitForFunction(l => typeof S !== 'undefined' && S && l.every(n => S.recipes.some(r => r.name === n)), NOMS);
const verres = await p.evaluate(l => l.map(n => Verres.dessin(drinkOf(S.recipes.find(r => r.name === n)))), NOMS);
const html = `<!doctype html><meta charset="utf-8"><style>${police('P', 'pridi-latin-600-lettres.woff2')}${police('K', 'karla-latin-500-normal.woff2')}${police('B', 'big-shoulders-display-latin-800-normal.woff2')}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:#8A2F6E;color:#fff;--gl:rgb(255 255 255/.26)}
h1{position:absolute;left:72px;top:51.6px;margin:0;font:147.6px/.9 B;text-transform:uppercase}h1 i{font-style:normal;color:#F4C04E;display:block}
.nom{position:absolute;right:60px;top:57.6px;font:42px/1 P;display:flex;align-items:center;gap:6px}.nom svg{width:57.6px;height:57.6px}
p{position:absolute;left:72px;top:345.6px;margin:0;font:32.4px/1.5 K}
.v{position:absolute;left:60px;right:60px;bottom:26.4px;display:flex;justify-content:space-between;align-items:end;border-bottom:4.2px solid #fff}.v svg{display:block;flex:none}</style>
<h1>3 bouteilles.<i>14 cocktails.</i></h1><div class="nom">${lire('icons/icon.svg').replace(/<rect[^>]*>/, '').replace(/viewBox="[^"]*"/, 'viewBox="12 14 78 72"')}Zeste Cocktail</div>
<p>Gin, rhum, vodka et de quoi les allonger. Zeste trouve les recettes.</p><div class="v">${verres.join('')}</div>`;
await p.goto('about:blank'); await p.setContent(html); await p.evaluate(() => document.fonts.ready);
/* Chaque verre est rogné à sa largeur utile, sans son ombre, puis tous sont mis à la même échelle. */
await p.evaluate(async () => {
  const l = [...document.querySelectorAll('.v svg')], cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true }), larg = [];
  cv.width = 560; cv.height = 680;
  for (const s of l) {
    s.querySelector(':scope>path').remove(); s.setAttribute('viewBox', '-10 -25 140 170');
    const i = new Image(), c = s.cloneNode(true); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', 560); c.setAttribute('height', 680);
    i.src = 'data:image/svg+xml,' + encodeURIComponent(c.outerHTML.replaceAll('var(--gl)', '#fff')); await i.decode(); x.clearRect(0, 0, 560, 680); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, 560, 680).data; let a = 560, z = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 60) { const X = (k >> 2) % 560; if (X < a) a = X; if (X > z) z = X; }
    larg.push([a / 4 - 10, (z + 1) / 4 - 10]);
  }
  const k = 1008 / larg.reduce((t, [a, z]) => t + z - a, 0);
  l.forEach((s, i) => { const [a, z] = larg[i]; s.setAttribute('viewBox', `${a} -25 ${z - a} 165`); s.style.width = (z - a) * k + 'px'; });
});
await p.screenshot({ path: path.join(ROOT, 'icons/og.png') }); await b.close();
