// Asset budget and Radiology Darkroom checks (v2.0 build brief, "Performance & asset budgets" and "Design system").
//   node --test tools/site/budget.test.mjs
// 1. Landing and reading routes load no three.js or WebGL code, following every static script and import.
//    3D routes (the Lab drill, any new 3D game) are allowed and listed, so a new one is a decision.
// 2. Radiograph and 3D frames use the darkroom surface, never pure black.
// Zero dependencies. Reads files only; no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");

// every script a page loads before any learner action: <script src>, the import map's "three", static and relative imports
function eagerScripts(page) {
  const seen = new Set(), html = rd(page);
  const map = JSON.parse((html.match(/<script type="importmap">([\s\S]*?)<\/script>/) ?? [, '{"imports":{}}'])[1]).imports ?? {};
  const visit = (p) => {
    p = normalize(p).replace(/^\/+/, "");
    if (seen.has(p) || !existsSync(join(ROOT, p))) return;
    seen.add(p);
    const src = rd(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const [, spec] of src.matchAll(/^\s*import\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/gm)) {
      if (map[spec]) visit(map[spec]);
      else if (spec.startsWith("/")) visit(spec);
      else if (spec.startsWith(".")) visit(join(dirname(p), spec));
    }
  };
  for (const [, s] of html.matchAll(/<script\b[^>]*\bsrc="(\/[^"?#]+)"/g)) visit(s);
  return [...seen];
}
const isWebGL = (p) => /three|scfe3d|stage3d|RoomEnvironment|OrbitControls/i.test(p) || /WebGLRenderer|getContext\(\s*['"]webgl/.test(rd(p));

const READING = [
  "index.html", "about.html", "404.html", "viva/index.html", "finals/index.html",
  "research/index.html", "calc/index.html",
  "games/index.html", "games/rat-sharpshooting/index.html", "games/comet-reef/index.html", "lab/weak-spots/index.html", "lab/draw-the-line/index.html",
  "lesson/supracondylar/index.html", "lesson/scoliosis/index.html",
];
// pages whose purpose includes a 3D figure; three.js may load with the page
const THREE_D = [];

test("landing and reading routes load 0 KB of three.js or WebGL code", () => {
  for (const page of READING) {
    const heavy = eagerScripts(page).filter(isWebGL);
    assert.deepEqual(heavy, [], `${page} loads ${heavy.join(", ")}`);
  }
});

test("the Lab drill fetches its 3D view only when the learner asks for it", () => {
  for (const page of ["lab/draw-the-line/index.html"]) {
    assert.equal(eagerScripts(page).filter(isWebGL).length, 0, page);
  }
  assert.match(rd("lab/draw-the-line/ui.js"), /await import\('\/lab\/draw-the-line\/view3d\.js'\)/);
});

test("a game fetches its 3D code only when the player taps Play", () => {
  const run = rd("games/kit/run.js");
  assert.match(run, /await Promise\.all\(\[cfg\.load\(\), layoutOnly \? null : import\('\.\/stage\.js'\)\]\)/);
  for (const g of ["rat-sharpshooting", "comet-reef"]) assert.match(rd(`games/${g}/main.js`), /load: \(\) => import\('\.\/scene\.js'\)/);
});

test("every page that loads three.js eagerly is on the 3D list", () => {
  const pages = readFileSync(join(ROOT, "sitemap.xml"), "utf8").match(/<loc>[^<]+<\/loc>/g)
    .map((l) => l.replace(/<\/?loc>/g, "").replace("https://www.orthosg.org/", ""))
    .map((u) => (u === "" ? "index.html" : u.endsWith(".html") ? u : `${u.replace(/\/$/, "")}/index.html`))
    .filter((p) => existsSync(join(ROOT, p)) && statSync(join(ROOT, p)).isFile());
  assert.ok(pages.length >= 11, `sitemap lists ${pages.length} pages`);
  for (const p of pages) if (eagerScripts(p).some(isWebGL)) assert.ok(THREE_D.includes(p), `${p} loads 3D code but is not on the 3D list`);
});

test("radiograph and 3D frames use the darkroom surface, never pure black", () => {
  assert.match(rd("tokens.css"), /--osg-dark:#0b1628/i);
  for (const file of ["editorial.css", "lab/draw-the-line/drills.css"]) {
    const css = rd(file).replace(/@media print\{[\s\S]*?\}\}/g, "");
    for (const rule of css.match(/[^{}]+\{[^{}]*\}/g) ?? []) {
      if (/mask-image|box-shadow|text-shadow/.test(rule) && !/background(-color)?:\s*(#000\b|#000000|black)/i.test(rule)) continue;
      assert.doesNotMatch(rule, /background(-color)?:\s*(#000\b|#000000|black)\b/i, `${file}: ${rule.trim().slice(0, 80)}`);
    }
  }
});
