// node --test tools/arcade/arcade.test.mjs : what both games promise. One pinned 3D library, nothing from outside, small downloads,
// a light scene, readable colours, the safety banner, and storage only after a tick.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const rd = (f) => readFileSync(f, "utf8"), files = (function walk(d) { return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }); })("games");
const GAMES = readdirSync("games").filter((d) => existsSync(`games/${d}/rules.js`)), own = files.filter((f) => !f.startsWith("games/three/")), LIB = "games/three/three-games.js";
const gz = (list) => list.reduce((n, f) => n + gzipSync(readFileSync(f), { level: 9 }).length, 0);

test("the 3D library is the recorded build of Three.js r187, with its licence", async () => {
  const b = JSON.parse(rd("tools/arcade/bundle.json")), lib = readFileSync(LIB);
  assert.equal(createHash("sha256").update(lib).digest("hex"), b.sha256); assert.equal(b.three, "0.187.0"); assert.match(rd(LIB), /"187"/); assert.match(rd("games/three/LICENSE.txt"), /MIT License/);
  const names = Object.keys(await import(`../../${LIB}`)).sort(), asked = rd("tools/arcade/three-entry.js").match(/\{([\s\S]*)\}/)[1].split(",").map((s) => s.trim()).filter(Boolean).sort(); assert.deepEqual(names, asked);
  for (const f of own.filter((f) => f.endsWith(".js"))) for (const [, list] of rd(f).matchAll(/import \{([^}]*)\} from '[^']*three-games\.js'/g)) for (const n of list.split(",").map((s) => s.trim()).filter(Boolean)) assert.ok(names.includes(n), `${f}: ${n}`);
});

test("nothing comes from outside: no web address, model or picture file, and every import exists", () => {
  for (const f of own) {
    assert.match(f, /\.(html|js|css)$/, f); if (f.endsWith(".html")) continue; const s = rd(f);
    assert.doesNotMatch(s, /https?:|\/\/[a-z]+\.[a-z]|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|TextureLoader|GLTF|url\(/, f);
    for (const [, spec] of s.matchAll(/(?:from |import\()'(\.[^']+)'/g)) assert.ok(existsSync(join(dirname(f), spec)), `${f}: ${spec}`);
  }
});

test("downloads: 3D library up to 150 KB, each game's own code up to 45 KB, first Play up to 200 KB, compressed", () => {
  assert.ok(gz([LIB]) <= 150 * 1024); for (const g of GAMES) { const n = gz(own.filter((f) => f.endsWith(".js") && (f.startsWith("games/kit/") || f.startsWith(`games/${g}/`)))); assert.ok(n <= 45 * 1024, `${g}: ${n}`); assert.ok(n + gz([LIB]) <= 200 * 1024); }
});

test("the busiest wave stays within 80 draws and 60,000 triangles, and every shape sits at a real position", async () => {
  for (const g of GAMES) {
    const R = await import(`../../games/${g}/rules.js`), { makeWorld } = await import(`../../games/${g}/scene.js`);
    for (const aspect of [0.62, 1.9]) {
      const w = makeWorld(), s = R.newGame(5, { aspect, wave: 12 }); w.resize(aspect); let aim = { x: 0, y: 0 }, most = 0, tris = 0;
      for (let i = 0; i < 60 * 40; i++) {
        aim = R.demo(s, aim, 0.4); const seen = R.step(s, aim); w.frame(s, 1, 1 / 60, seen, aim); if (i % 20) continue; let calls = 0, t = 0;
        w.scene.traverseVisible((o) => { if (!(o.isMesh || o.isPoints) || (o.isInstancedMesh && !o.count)) return; const g2 = o.geometry, n = (g2.index ?? g2.attributes.position).count / 3 * (o.isInstancedMesh ? o.count : o.isPoints ? 0 : 1), shadow = w.shadows && o.castShadow ? 2 : 1; calls += shadow; t += n * shadow; assert.ok([...o.position, ...o.scale].every(Number.isFinite), g); });
        most = Math.max(most, calls); tris = Math.max(tris, t);
      }
      assert.ok(most <= 80, `${g}: ${most} draws`); assert.ok(tris <= 60000, `${g}: ${tris} triangles`);
    }
  }
});

test("text colours reach 4.5:1 on the panels, and buttons use the site's teal", () => {
  const T = Object.fromEntries([...rd("tokens.css").matchAll(/(--osg-[a-z0-9-]+):(#[0-9a-f]{3,6})/gi)].map((m) => [m[1], m[2].length === 4 ? "#" + [...m[2].slice(1)].map((c) => c + c).join("") : m[2]]));
  const L = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.equal(T["--osg-dark"].toLowerCase(), "#0b1628"); assert.equal(T["--osg-teal"].toLowerCase(), "#087f78");
  // the score bar is 86% navy: measure it over white, the worst scene
  const bar = "#" + [11, 22, 40].map((c) => Math.round(c * 0.86 + 255 * 0.14).toString(16).padStart(2, "0")).join("");
  for (const c of ["#ffffff", T["--osg-on-dark"], T["--osg-on-dark-muted"], T["--osg-teal-light"], T["--osg-copper-light"]]) { assert.ok(ratio(c, T["--osg-dark"]) >= 4.5, c); assert.ok(ratio(c, bar) >= 4.5, `${c} on the score bar`); }
  assert.ok(ratio("#ffffff", T["--osg-teal"]) >= 4.5); const css = rd("games/games.css"); assert.match(css, /\.gm-main\{background:var\(--osg-teal\)/); assert.doesNotMatch(css, /[^-]color:var\(--osg-teal\)/);
});

test("each game page: hidden from search engines, just for fun, no 3D code before Play, storage only in the two designated helpers, banner kept", () => {
  for (const g of GAMES) {
    const h = rd(`games/${g}/index.html`); assert.match(h, /<meta name="robots" content="noindex">/); assert.match(h, /Just for fun\. Nothing here is teaching or assessment/); assert.match(h, /<noscript>/); assert.match(h, /needs 3D graphics \(WebGL\)/);
    assert.doesNotMatch(h, /three-games|<img|<picture/); assert.doesNotMatch(rd(`games/${g}/main.js`), /^import .*(three|scene|stage)/m); assert.ok(rd("games/index.html").includes(`href="/games/${g}/"`), g);
  }
  assert.doesNotMatch(rd("games/kit/run.js"), /^import .*(three|stage)/m);
  for (const f of own.filter((f) => /\.(js|html)$/.test(f) && !["games/kit/best.js","games/kit/prefs.js"].includes(f))) assert.doesNotMatch(rd(f), /localStorage|sessionStorage|indexedDB|document\.cookie/, f);
  const css = rd("games/games.css"); for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/display:none|visibility:hidden/.test(body)) assert.doesNotMatch(sel, /osg-banner|osg-shell\s*$/, sel);
});

test("the games hold no clinical words and no trade names", () => {
  for (const f of own.filter((f) => /rat-|reef|kit\//.test(f) && f.endsWith(".js"))) assert.doesNotMatch(rd(f), /patient|fracture|radiograph|x-ray|hospital|surgeon|invader/i, f);
});
