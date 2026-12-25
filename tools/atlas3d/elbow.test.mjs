// The 3D elbow: a learner reads age from which centres are lit, so the model must hold exactly the six centres the page lists,
// follow the page's own ages, and never present the added growth plates and centres as real anatomy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const D = "atlas/elbow-ossification/", { parts } = JSON.parse(readFileSync(D + "model/elbow.json", "utf8")), buf = gunzipSync(readFileSync(D + "model/elbow.bin"));
const page = readFileSync(D + "index.html", "utf8"), js = readFileSync(D + "elbow3d.js", "utf8");
const read = (p) => { // same layout as atlas/anatomy/model.js
  const pos = [], idx = [], io = p.o + p.v * 6; let top = 0;
  for (let a = 0; a < 3; a++) { let q = 0; for (let k = 0; k < p.v; k++) { const j = p.o + a * p.v + k, z = buf[j] | (buf[j + p.v * 3] << 8); q += (z >>> 1) ^ -(z & 1); (pos[k] ??= [])[a] = p.lo[a] + q * p.s; } }
  for (let k = 0; k < p.i; k++) { const i = top - (buf[io + k] | (buf[io + p.i + k] << 8)); if (i === top) top++; idx.push(i); }
  return { pos, idx };
};
const M = Object.fromEntries(parts.map((p) => [p.n, read(p)]));
const mid = (n) => { const P = M[n].pos; return [0, 1, 2].map((a) => (Math.min(...P.map((p) => p[a])) + Math.max(...P.map((p) => p[a]))) / 2); };

test("the model holds the centres the page lists, and no others", () => {
  const listed = [...page.matchAll(/\{id:"([a-z]+)",name:/g)].map((m) => m[1]).sort();
  assert.equal(listed.length, 6);
  assert.deepEqual([...new Set(parts.filter((p) => p.n.startsWith("centre:")).map((p) => p.n.slice(7).replace(/\d$/, "")))].sort(), listed);
});
test("every piece is a closed, outward-facing solid", () => {
  for (const [n, { pos, idx }] of Object.entries(M)) {
    const E = new Map(); let vol = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]]];
      vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      for (let e = 0; e < 3; e++) { const u = idx[t + e], v = idx[t + (e + 1) % 3], k = u < v ? `${u}_${v}` : `${v}_${u}`; E.set(k, (E.get(k) ?? 0) + 1); }
    }
    assert.ok(vol > 0, `${n}: inside out`); assert.equal([...E.values()].filter((x) => x % 2).length, 0, `${n}: open edge`);
  }
});
test("right elbow: each centre lies where it should relative to the others", () => { // -x lateral, -y front, +z up
  const [cap, tro, med, lat, rad, olec] = ["cap", "tro1", "med", "lat", "rad", "olec"].map((n) => mid(`centre:${n}`));
  assert.ok(lat[0] < cap[0] && cap[0] < tro[0] && tro[0] < med[0], "lateral to medial");
  assert.ok(rad[2] < cap[2] && Math.abs(rad[0] - cap[0]) < 5, "radial head faces the capitellum");
  assert.ok(olec[1] > tro[1] + 10, "olecranon behind the trochlea"); assert.ok(lat[2] > cap[2] && med[2] > tro[2], "epicondyles above the joint");
});
test("ages live only in the page, and what was added is labelled as illustration", () => {
  assert.match(js, /age >= at\[id\]/); assert.match(page, /at:Object\.fromEntries\(C\.map/);
  assert.match(page, /<strong>Real anatomy:<\/strong>/); assert.match(page, /<strong>Illustration added by OrthoSG:<\/strong>/);
  assert.match(page, /BodyParts3D, © The Database Center for Life Science licensed under/);
});
test("the flat drawing returns when the 3D files cannot be fetched", () => { assert.match(page, /elbow3d\.js" onerror=/); assert.match(page, /<svg id="elbow"/); });
test("view buttons never change the sex setting", () => { assert.ok(!page.includes('$$(".seg button")')); });
