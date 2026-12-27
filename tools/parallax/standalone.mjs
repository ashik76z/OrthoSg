// Build the standalone offline edition:  node tools/parallax/standalone.mjs <out-dir>
// Copies PARALLAX with the few site files it needs, keeping the same relative layout, so it opens straight from
// disk (file://) with no server and no network. Fonts resolve locally; the only outside address left is the
// "orthoSG" brand link, which loads nothing.
import { mkdirSync, cpSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("../..", import.meta.url).pathname;
const out = process.argv[2];
if (!out) { console.error("usage: node tools/parallax/standalone.mjs <out-dir>"); process.exit(1); }
if (existsSync(out)) rmSync(out, { recursive: true });
mkdirSync(join(out, "fonts"), { recursive: true });
cpSync(join(ROOT, "parallax"), join(out, "parallax"), { recursive: true });
for (const f of ["shell.css", "favicon.svg"]) cpSync(join(ROOT, f), join(out, f));
const tokens = readFileSync(join(ROOT, "tokens.css"), "utf8");
const fonts = [...tokens.matchAll(/url\(\/fonts\/([^)]+)\)/g)].map((m) => m[1]);
for (const f of fonts) cpSync(join(ROOT, "fonts", f), join(out, "fonts", f));
writeFileSync(join(out, "tokens.css"), tokens.replace(/url\(\/fonts\//g, "url(fonts/"));
for (const page of ["parallax/index.html", "parallax/examiner/index.html"]) {
  const p = join(out, page);
  writeFileSync(p, readFileSync(p, "utf8").replace('href="/" aria-label="OrthoSG home"', 'href="https://www.orthosg.org/" aria-label="OrthoSG home"'));
}
writeFileSync(join(out, "OPEN-ME.txt"), `PARALLAX standalone offline edition (private preview)

Open parallax/index.html in a current browser (Chrome, Edge, Firefox or Safari). No server, no network, no install.
The examiner view is parallax/examiner/index.html.

Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.

Nothing is stored or sent. Answers and progress vanish when the page closes.
`);
console.log(`standalone edition written to ${out}: parallax/, tokens.css, shell.css, favicon.svg, ${fonts.length} fonts`);
