// The 3D anatomy page: every model file decodes to what the manifest says, the source is credited,
// and the page says plainly that it is an adult model with gaps. A learner must never meet a mislabelled or half-loaded part.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const DIR = "atlas/anatomy/models/", m = JSON.parse(readFileSync(DIR + "manifest.json", "utf8")), page = readFileSync("atlas/anatomy/index.html", "utf8"), js = readFileSync("atlas/anatomy/anatomy3d.js", "utf8");
const packs = Object.entries(m.regions).flatMap(([r, d]) => Object.entries(d.layers).map(([l, p]) => ({ r, l, ...p })));

test("model files and manifest agree: nothing missing, nothing left over, small enough for a phone", () => {
  assert.deepEqual(readdirSync(DIR).filter((f) => f.endsWith(".bin")).sort(), packs.map((p) => `${p.r}-${p.l}.bin`).sort());
  let total = 0;
  for (const p of packs) { const n = readFileSync(`${DIR}${p.r}-${p.l}.bin`).length; total += n; assert.ok(n < 700_000, `${p.r}-${p.l}: ${n} bytes`); }
  assert.ok(total < 4_000_000, `${total} bytes in all`);
});
test("every part decodes inside its file, with triangles that point at its own vertices", () => {
  for (const p of packs) {
    const buf = gunzipSync(readFileSync(`${DIR}${p.r}-${p.l}.bin`)); let end = 0;
    for (const x of p.parts) {
      assert.equal(x.o, end, `${p.r}/${x.n}: gap in the file`); assert.equal(x.i % 3, 0);
      const io = x.o + x.v * 6; let top = 0;
      for (let k = 0; k < x.i; k++) { const i = top - (buf[io + k] | (buf[io + x.i + k] << 8)); assert.ok(i >= 0 && i < x.v, `${p.r}/${x.n}: bad triangle`); if (i === top) top++; }
      end = io + x.i * 2;
    }
    assert.equal(end, buf.length, `${p.r}-${p.l}: length`);
  }
});
test("names are unique within a layer, so a self-test answer is never ambiguous", () => {
  for (const p of packs) { const n = p.parts.map((x) => x.n); assert.equal(new Set(n).size, n.length, `${p.r}-${p.l}`); }
});
test("the page has a button for every region and every control the viewer needs", () => {
  assert.deepEqual([...page.matchAll(/data-r="([a-z]+)"/g)].map((x) => x[1]).sort(), Object.keys(m.regions).sort());
  for (const id of new Set([...js.matchAll(/\$\('#(a3d[a-z0-9-]*)'\)/g)].map((x) => x[1]))) assert.ok(page.includes(`id="${id}"`), id);
});
test("links from other Atlas pages open a region that exists", () => {
  for (const d of readdirSync("atlas").filter((f) => !f.includes(".") && f !== "anatomy")) {
    const r = readFileSync(`atlas/${d}/index.html`, "utf8").match(/\/atlas\/anatomy\?r=([a-z]+)/)?.[1]; assert.ok(m.regions[r], d);
  }
});
test("credit, licence and the adult-model limits are on the page; no outside host is contacted", () => {
  assert.ok(page.includes("BodyParts3D, © The Database Center for Life Science licensed under"));
  assert.match(page, /Adult reference anatomy, not a child/); assert.match(page, /no growth plates/); assert.match(page, /medial circumflex femoral artery/);
  assert.ok(!/fetch\(['"`]https?:|from ['"]https?:/.test(js)); assert.ok(readFileSync("atlas/anatomy/three/LICENSE.txt", "utf8").includes("MIT"));
});
