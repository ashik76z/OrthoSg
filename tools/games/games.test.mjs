// Arcade checks: shared shell and sources identical on every page, safety banner, scripts parse,
// no storage beyond the keys the Arcade already used, and this-visit state kept in sessionStorage only.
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
  assert.equal((shell.match(/localStorage/g) || []).length, 2, "shell: localStorage used only inside store()");
  assert.match(shell, /visit\(k,v\)\{try\{if\(v===undefined\)return sessionStorage/, "shell: this-visit state must use sessionStorage");
});
