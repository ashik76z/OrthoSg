// Arcade checks: shared shell and sources identical on every page, safety banner, scripts parse,
// no storage beyond the keys the Arcade already used, and this-visit state in sessionStorage unless the learner opts in to keeping it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DIR = new URL("../../games/", import.meta.url);
const pages = readdirSync(DIR).filter((f) => f.endsWith(".html"));
const read = (f) => readFileSync(new URL(f, DIR), "utf8");
const block = (h, name) => { const a = h.indexOf("\nconst " + name + " = {\n"), b = h.indexOf("\n};\n", a); return a < 0 || b < 0 ? null : h.slice(a, b); };
const BANNER = "Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.";

test("every Arcade page carries the same shared shell and source list", () => {
  const ref = read("index.html");
  for (const f of pages) {
    const h = read(f);
    assert.ok(block(h, "Shell"), f + ": shell missing");
    assert.equal(block(h, "Shell"), block(ref, "Shell"), f + ": shell differs from games/index.html");
    assert.equal(block(h, "SRC"), block(ref, "SRC"), f + ": source list differs from games/index.html");
  }
});

test("every Arcade page shows the safety banner", () => {
  for (const f of pages) assert.ok(read(f).includes(BANNER), f + ": safety banner missing");
});

test("inline scripts parse", () => {
  for (const f of pages) {
    for (const m of read(f).matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/application\/ld\+json|importmap/.test(m[1])) continue;
      if (/type="module"/.test(m[1])) { const t = join(mkdtempSync(join(tmpdir(), "arcade-")), "m.mjs"); writeFileSync(t, m[2]);
        const r = spawnSync(process.execPath, ["--check", t], { encoding: "utf8" }); assert.equal(r.status, 0, f + ": module script does not parse\n" + r.stderr); continue; }
      assert.doesNotThrow(() => new vm.Script(m[2], { filename: f }), f);
    }
  }
});

test("long-term storage is limited to the keys the Arcade already used", () => {
  const allowed = /^orthosg-(best-|mute$|conn-)/;
  for (const f of pages) {
    const h = read(f).replace(block(read(f), "Shell"), "");
    assert.ok(!/localStorage/.test(h), f + ": uses localStorage outside the shared shell");
    for (const m of h.matchAll(/Shell\.store\("([^"]+)"/g)) assert.match(m[1], allowed, f + ": new stored key " + m[1]);
  }
  const shell = block(read("index.html"), "Shell");
  // localStorage only in store(), keep(), visit() (when the learner opted in) and setKeep()
  assert.equal((shell.match(/localStorage/g) || []).length, 5, "shell: localStorage used only in store(), keep(), visit() and setKeep()");
  assert.match(shell, /visit\(k,v\)\{try\{const s=this\.keep\(\)\?localStorage:sessionStorage;/, "shell: this-visit state uses sessionStorage unless kept");
});

// fake Web Storage for running the shared shell outside a browser
const fakeStorage = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null,
  getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; };
const loadShell = (L, S) => { const ctx = { localStorage: L, sessionStorage: S }; vm.createContext(ctx);
  vm.runInContext(block(read("index.html"), "Shell") + "\n};\nthis.Shell = Shell;", ctx); return ctx.Shell; };

test("keeping progress is opt-in: nothing goes to localStorage until the learner ticks the box", () => {
  const L = fakeStorage(), S = fakeStorage(), Sh = loadShell(L, S);
  Sh.visit("played", "2"); Sh.visit("games", "cast-patrol");
  assert.equal(L._m.size, 0, "nothing stored long-term by default");
  assert.equal(S.getItem("orthosg-visit-played"), "2");
  Sh.setKeep(true);
  assert.equal(L.getItem("orthosg-keep"), "1");
  assert.equal(L.getItem("orthosg-visit-played"), "2", "this visit is copied over when switched on");
  Sh.visit("played", "3");
  assert.equal(L.getItem("orthosg-visit-played"), "3");
  L.setItem("orthosg-kept-drills-tally", "{}"); L.setItem("orthosg-best-x", "9");
  Sh.setKeep(false);
  assert.equal(L.getItem("orthosg-keep"), null);
  assert.equal(L.getItem("orthosg-visit-played"), null, "unticking forgets kept visit state");
  assert.equal(L.getItem("orthosg-kept-drills-tally"), null, "unticking forgets the tools' kept progress too");
  assert.equal(L.getItem("orthosg-best-x"), "9", "best scores are untouched");
  assert.equal(S.getItem("orthosg-visit-played"), "3", "the current visit carries on in this tab");
});

// The shared list is still identical across pages; a game may extend it with
// its own clinical references, without overriding an existing source.
function pageSources(h) {
  const shared = vm.runInNewContext(block(h, "SRC") + "\n}; SRC;");
  for (const m of h.matchAll(/Object\.assign\(SRC,\{([\s\S]*?)\}\);/g)) {
    const local = vm.runInNewContext("({" + m[1] + "})");
    for (const [k, v] of Object.entries(local)) {
      assert.ok(!Object.hasOwn(shared, k), "source override: " + k);
      assert.ok(v.t && /^https:\/\//.test(v.u), "invalid game-specific source: " + k);
      shared[k] = v;
    }
  }
  return shared;
}

test("game-specific references resolve without changing shared citations", () => {
  for (const f of pages) {
    const h = read(f), sources = pageSources(h);
    for (const m of h.matchAll(/Shell\.sources\(\[([^\]]*)\]/g)) {
      const keys = vm.runInNewContext("[" + m[1] + "]");
      for (const k of keys) assert.ok(Object.hasOwn(sources, k), f + ": unknown source " + k);
    }
  }
});

test("Ortho Connections: every tile belongs to exactly one group and fits on a phone", () => {
  const h = read("ortho-connections.html"), a = h.indexOf("const POOL=["), b = h.indexOf("\n];\n", a);
  const POOL = vm.runInNewContext(h.slice(a + "const POOL=".length, b + 3));
  const srcKeys = new Set(Object.keys(pageSources(h)));
  assert.ok(POOL.length >= 40, "pool has " + POOL.length + " groups");
  const seen = new Map();
  for (const g of POOL) {
    assert.equal(g.w.length, 4, g.n + ": needs four tiles");
    assert.ok(g.x && g.s.length, g.n + ": needs an explanation and a source");
    for (const k of g.s) assert.ok(srcKeys.has(k), g.n + ": unknown source " + k);
    for (const w of g.w) {
      const key = w.toLowerCase().replace(/[^a-z0-9]/g, "");
      assert.ok(!seen.has(key), "tile “" + w + "” is in both " + seen.get(key) + " and " + g.n);
      seen.set(key, g.n);
      assert.ok(w.replace(/[\u00AD\u200B]/g, "").length <= 23, "tile too long for a phone: " + w);
    }
  }
});
