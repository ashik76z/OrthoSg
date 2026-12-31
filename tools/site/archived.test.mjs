// node --test tools/site/archived.test.mjs : sections in _archive stay offline, and no live page has a dead internal link.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const isFile = (p) => existsSync(join(ROOT, p)) && statSync(join(ROOT, p)).isFile();
const ignored = rd(".vercelignore").split(/\s+/).filter(Boolean).map((x) => x.replace(/\/$/, ""));
const served = []; (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f), rel = relative(ROOT, p); if (f.startsWith(".") || f === "node_modules" || ignored.includes(rel)) continue; statSync(p).isDirectory() ? walk(p) : served.push(rel); } })(ROOT);
const text = served.filter((f) => /\.(html|js|css|json|xml|txt|webmanifest)$/.test(f) && !/\/(three|vendor)\//.test(f));

// address on the site -> why it is offline (_archive/README.md)
const GONE = /\/atlas(?![a-z0-9_-])|\/lab\/scfe-pinning|\/lesson\/(ddh|perthes|physis|scfe)\b|\/literature(?![a-z0-9_-])|\/games\/(axis-hunter|c-arm-sniper|cast-patrol|cobb-angle-sniper|fracture-or-physis|gait-detective|night-float|ortho-connections|pavlik-fitter|ponseti-sculptor|assets|img)\b|lit-archive|\/img\/(atlas-|literature-hero|(about-res|home-spot)-(atlas|literature|arcade))/;
// the drill's source list names the Atlas page it was approved with; ui.js does not show the address
const NAMED = { "lab/draw-the-line/drills.js": "href: '/atlas/ddh'" };

test("the archive is not deployed and the archived folders have left the site", () => {
  assert.ok(ignored.includes("_archive"));
  for (const d of ["atlas", "lab/scfe-pinning", "lesson/ddh", "lesson/perthes", "lesson/physis", "lesson/scfe", "literature", "content/literature", "tools/literature", "tools/games", "lit-archive.js"]) assert.ok(!existsSync(join(ROOT, d)), d);
});

test("no served file names an archived address: pages, scripts, styles, search data, sitemap, offline copy, manifest", () => {
  assert.ok(text.length > 60);
  for (const f of text) {
    let s = rd(f);
    if (NAMED[f]) { assert.equal(s.split(NAMED[f]).length, 2, f); s = s.replace(NAMED[f], ""); }
    const m = s.match(GONE);
    assert.ok(!m, `${f}: ${m && s.slice(Math.max(0, m.index - 40), m.index + 60)}`);
  }
  assert.doesNotMatch(rd("lab/draw-the-line/ui.js"), /\bs\.(href|via)\b(?! *,)/, "the drill must not link to the archived page");
});

test("the ten old games stay offline, and only Home, search and the games themselves lead to /games", () => {
  const old = readdirSync(join(ROOT, "_archive/games/site")).filter((f) => f.endsWith(".html") && f !== "index.html").map((f) => f.replace(".html", ""));
  assert.equal(old.length, 10);
  for (const g of old) { assert.match(`/games/${g}.html`, GONE, g); for (const p of [`games/${g}.html`, `games/${g}`]) assert.ok(!existsSync(join(ROOT, p)), p); }
  // the Games page may be found by search; the games themselves are reached through it
  assert.doesNotMatch(rd("games/index.html"), /noindex/); assert.match(rd("sitemap.xml"), /orthosg\.org\/games</); assert.doesNotMatch(rd("sitemap.xml"), /\/games\//);
  for (const p of ["index.html", "about.html", "viva/index.html"]) assert.doesNotMatch(rd(p).match(/<header[\s\S]*?<\/header>/)[0] + rd(p).match(/<footer[\s\S]*?<\/footer>/)[0], /\/games/, `${p}: menu and footer hold teaching pages only`);
  for (const f of text.filter((x) => !["index.html", "sitemap.xml", "site-data.js"].includes(x) && !x.startsWith("games/"))) assert.doesNotMatch(rd(f), /["'`(]\/games\b|orthosg\.org\/games\b/, f);
});

test("nothing publishes by itself: no scheduled workflow, none that can write to the repository, no literature job", () => {
  const dir = ".github/workflows", files = readdirSync(join(ROOT, dir));
  assert.ok(files.length > 0);
  for (const f of files) {
    assert.doesNotMatch(f, /literature/);
    assert.doesNotMatch(rd(`${dir}/${f}`), /^\s*schedule:|:\s*write\b|write-all/m, f);
  }
});

test("every internal link, script, style and picture on every served page resolves, and so does its anchor", () => {
  const v = JSON.parse(rd("vercel.json")), to = Object.fromEntries([...v.rewrites, ...v.redirects.filter((r) => !r.has)].map((r) => [r.source, r.destination]));
  const fileOf = (path) => { const p = (to[path] ?? path).replace(/^\//, ""); return [p, join(p, "index.html"), p.replace(/\/$/, "") + ".html", p + ".mjs"].find(isFile); };
  let n = 0;
  for (const f of served.filter((x) => x.endsWith(".html"))) {
    for (const [, raw] of rd(f).replace(/<!--[\s\S]*?-->/g, "").matchAll(/(?<![\w-])(?:href|src)="([^"]*)"/g)) {
      const u = new URL(raw.replace(/&amp;/g, "&"), `https://www.orthosg.org/${f.replace(/index\.html$/, "")}`);
      if (u.origin !== "https://www.orthosg.org" || u.pathname.startsWith("/_vercel/") || raw.includes("${") || raw.includes("'+")) continue;
      const hit = fileOf(decodeURIComponent(u.pathname));
      assert.ok(hit, `${f}: ${raw}`); n++;
      const id = decodeURIComponent(u.hash.slice(1));
      if (id && hit.endsWith(".html") && !hit.startsWith("parallax/"))   // PARALLAX reads its # as a view name, not an anchor
        assert.match(rd(hit), new RegExp(`id="(t-)?${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), `${f}: ${raw}`);
    }
  }
  assert.ok(n > 550, `${n} links read`);
});

test("module scripts and import maps resolve too", () => {
  const map = JSON.parse(rd("lab/draw-the-line/index.html").match(/<script type="importmap">([^<]+)</)[1]).imports;
  assert.ok(isFile(map.three.slice(1)));
  for (const f of served.filter((x) => x.endsWith(".js"))) for (const [, s] of rd(f).matchAll(/(?:from|import\()\s*['"](\.?\.?\/[^'"]+\.js)['"]/g))
    assert.ok(isFile(s.startsWith("/") ? s.slice(1) : join(dirname(f), s)), `${f}: ${s}`);
  for (const f of ["LICENSE.txt", "OrbitControls.js", "three.core.js", "three.module.js"]) assert.ok(isFile(`lab/draw-the-line/three/${f}`), f);
});
