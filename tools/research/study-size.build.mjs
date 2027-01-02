// Writes the still figures and the results table into research/study-size/index.html, using the page's own model and drawing code.
// The stills are what readers without JavaScript, and print, see. Header and footer come from tools/site/build.mjs.
// Usage: node tools/research/study-size.build.mjs          (write)
//        node tools/research/study-size.build.mjs --check  (exit 1 if index.html is out of date)
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const DIR = new URL('../../research/study-size/', import.meta.url), r = (f) => readFileSync(new URL(f, DIR), 'utf8');
export function load() { const ctx = vm.createContext({ Math, parseInt }); vm.runInContext(r('data.js') + r('model.js') + r('scene.js') + ';globalThis.M=Model;globalThis.S=Scene;', ctx); return ctx; }
const { M, S } = load(), n1 = (v) => +v.toFixed(1);
// a small stand-in for the canvas that writes SVG, so printed figures use the same drawing code
class Svg { constructor() { this.o = []; this.globalAlpha = 1; this.dash = []; this.d = ''; }
  a() { return this.globalAlpha < .995 ? ` opacity="${+this.globalAlpha.toFixed(2)}"` : ''; }
  beginPath() { this.d = ''; } moveTo(x, y) { this.d += `M${n1(x)} ${n1(y)}`; } lineTo(x, y) { this.d += `L${n1(x)} ${n1(y)}`; } closePath() { this.d += 'Z'; }
  arc(x, y, q) { this.d += `M${n1(x - q)} ${n1(y)}a${n1(q)} ${n1(q)} 0 1 0 ${n1(2 * q)} 0a${n1(q)} ${n1(q)} 0 1 0 ${n1(-2 * q)} 0Z`; }
  setLineDash(x) { this.dash = x; }
  fill() { this.o.push(`<path d="${this.d}" fill="${this.fillStyle}"${this.a()}/>`); }
  stroke() { this.o.push(`<path d="${this.d}" fill="none" stroke="${this.strokeStyle}" stroke-width="${n1(this.lineWidth)}"${this.dash.length ? ` stroke-dasharray="${this.dash.join(' ')}"` : ''}${this.a()}/>`); }
  fillRect(x, y, w, h) { this.o.push(`<path d="M${x} ${y}h${w}v${h}h${-w}Z" fill="${this.fillStyle}"/>`); }
  t(s, x, y, extra) { const m = /^(\d+) ([\d.]+)px/.exec(this.font), an = { left: 'start', center: 'middle', right: 'end' }[this.textAlign]; this.o.push(`<text x="${n1(x)}" y="${n1(y + m[2] * .35)}" text-anchor="${an}" font-size="${m[2]}" font-weight="${m[1]}" ${extra}>${s}</text>`); }
  strokeText(s, x, y) { this.t(s, x, y, `fill="none" stroke="${this.strokeStyle}" stroke-width="${this.lineWidth}" stroke-linejoin="round"`); } fillText(s, x, y) { this.t(s, x, y, `fill="${this.fillStyle}"`); } }
const fig = (kind, n, opt, cap) => { const g = new Svg(), W = 760, H = 500, st = M.study(M.TEAM, n); S.draw(g, W, H, S.settled(kind, n, { top: 14, ...opt }));
  return `<figure class="ss-still"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${cap}" font-family="IBM Plex Sans,Segoe UI,system-ui,sans-serif">${g.o.join('')}</svg><figcaption>${cap}</figcaption></figure>`; };
const figs = [
  fig('floor', 12, {}, 'The first report: 12 throws of each fold. The interval for the gap runs from −0.38 m to 1.48 m and crosses zero. Made-up data.'),
  fig('floor', 64, {}, 'The second report: 64 throws of each fold. The interval runs from 0.15 m to 0.84 m and clears zero. Made-up data.'),
  fig('floor', 50, { showRef: true }, 'The same study cut to 50 throws of each fold. The interval now just crosses zero. The lower bar is the 64-throw result. Made-up data.'),
  fig('tray', 12, {}, 'One hundred made-up teams. Front: 12 throws of each fold, 20 teams find the difference (filled). Back: 64 throws, 81 teams find it.'),
  '',
  fig('floor', 12, { ghosts: true, showRef: true, refLabel: '64, had it carried on' }, 'The first report again, with the 52 throws of each fold that were never made shown as dotted outlines. Made-up data.')];
const rows = [5, 12, 20, 32, 50, 51, 64, 80, 100].map(n => { const s = M.study(M.TEAM, n), h = M.hundred(n); return `<tr><td>${n}</td><td>${M.num(s.gap)}</td><td>${M.num(s.lo)} to ${M.num(s.hi)}</td><td>${M.pText(s.p).replace('= ', '').replace('<', '&lt;')}</td><td>${h.found}</td><td>${M.num(h.meanFound)}</td><td>${Math.round(100 * M.power(n))}%</td></tr>`; }).join('');
const table = `<table><caption>The same made-up study at different sizes</caption><thead><tr><th scope="col">Throws of each fold</th><th scope="col">Measured gap (m)</th><th scope="col">95% interval (m)</th><th scope="col">P</th><th scope="col">Teams of 100 that found it</th><th scope="col">Their average gap (m)</th><th scope="col">Calculated power</th></tr></thead><tbody>${rows}</tbody></table>`;
let multi = 0; for (let t = 0; t < 100; t++) { let c = 0; for (let n = 6; n <= 100; n++) if (M.study(t, n).sig !== M.study(t, n - 1).sig) c++; if (c > 1) multi++; }

const fill = { table, multi: String(multi) }; figs.forEach((f, i) => { fill['fig' + i] = f; });
if (process.argv[1]?.endsWith('study-size.build.mjs')) {
  const before = r('index.html'); let html = before;
  for (const [k, body] of Object.entries(fill)) {
    const re = new RegExp(`<!-- build:${k} -->[\\s\\S]*?<!-- /build:${k} -->`);
    if (!re.test(html)) { console.error(`marker build:${k} missing`); process.exit(1); }
    html = html.replace(re, () => `<!-- build:${k} -->${body}<!-- /build:${k} -->`);
  }
  if (process.argv.includes('--check')) { if (html !== before) { console.error('research/study-size/index.html is out of date: run node tools/research/study-size.build.mjs'); process.exit(1); } console.log('research/study-size/index.html figures and table are current'); }
  else { writeFileSync(new URL('index.html', DIR), html); console.log('wrote five still figures and the results table'); }
}
