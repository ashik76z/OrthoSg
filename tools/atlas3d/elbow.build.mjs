// Builds the 3D elbow for /atlas/elbow-ossification from the right humerus, radius and ulna of BodyParts3D 4.0 (CC BY 4.0).
//   node tools/atlas3d/elbow.build.mjs <data dir> <three package dir>      (same folders as anatomy.build.mjs)
// WHAT IS REAL: the outer shape of every piece is the surface of the adult bone.
// WHAT IS AN ILLUSTRATION: where each growth plate divides the bone (PHYSIS below) and where each ossification centre
// sits inside its cartilage (CENTRES below) were placed by hand for teaching. They are not measured from a child.
// Method: signed distance to each bone on a 0.8 mm grid, divided along those surfaces, then turned back into closed meshes.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pack, parseObj, reorder } from "./pack.mjs";

const [DATA, PKG] = process.argv.slice(2);
if (!DATA || !PKG) { console.error("usage: elbow.build.mjs <data dir> <three package dir>"); process.exit(1); }
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "atlas", "elbow-ossification", "model");
const { MeshoptSimplifier } = await import(pathToFileURL(resolve(PKG, "examples/jsm/libs/meshopt_simplifier.module.js")));
await MeshoptSimplifier.ready;

// data axes, right arm: -x lateral, +x medial, -y front, +z up, millimetres
const H = 0.8, BAND = 3 * H, smax = (a, b, k = 2) => { const t = Math.max(0, Math.min(1, 0.5 + (a - b) / (2 * k))); return b + (a - b) * t + k * t * (1 - t); };
const FILE = { humerus: "FJ3368", radius: "FJ3349", ulna: "FJ3391" };
const BOX = { humerus: [[-246, -90, 1024], [-172, -46, 1128]], radius: [[-262, -104, 930], [-214, -56, 1040]], ulna: [[-248, -104, 930], [-192, -40, 1056]] };
// above zero on the cartilage side of the growth plate, below zero on the shaft side
const PHYSIS = {
  humerus: (x, y, z) => smax(1046.5 + 0.72 * smax(0, -223 - x, 4) + 0.35 * Math.max(0, -67 - y) - z, 0.92 * (x + 190.5) - 0.38 * (z - 1053)),
  radius: (x, y, z) => z - 1027.5,
  ulna: (x, y, z) => z - 1042.5 - 0.25 * (y + 54),
};
const CENTRES = {
  cap: ["humerus", [-230.5, -73.5, 1041], [9.5, 9.5, 8.5]], tro1: ["humerus", [-211, -72, 1040], [6, 7, 5.5]], tro2: ["humerus", [-199, -71.5, 1037.5], [5.5, 7, 6]],
  med: ["humerus", [-183.5, -59, 1052], [8, 7.5, 9]], lat: ["humerus", [-237.5, -61, 1053], [6, 7, 7]],
  rad: ["radius", [-231, -72, 1031.8], [9.5, 9, 3.6]], olec: ["ulna", [-207.5, -53, 1047.5], [9, 7, 4.5]],
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function triDist(p, a, b, c) { // Ericson, closest point on a triangle
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  const at = (u, v) => Math.hypot(ap[0] - ab[0] * u - ac[0] * v, ap[1] - ab[1] * u - ac[1] * v, ap[2] - ab[2] * u - ac[2] * v);
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return at(1 - w, w); }
  const s = 1 / (va + vb + vc); return at(vb * s, vc * s);
}
function field(name) {
  const [lo, hi] = BOX[name], n = lo.map((l, i) => Math.ceil((hi[i] - l) / H) + 1), S = new Float32Array(n[0] * n[1] * n[2]).fill(BAND);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k), P = (i, j, k) => [lo[0] + i * H, lo[1] + j * H, lo[2] + k * H];
  const { pos, idx } = parseObj(readFileSync(join(DATA, "obj", `${FILE[name]}.obj`), "utf8"));
  const votes = new Uint8Array(S.length);
  for (let t = 0; t < idx.length; t += 3) {
    const T = [0, 1, 2].map((e) => pos.slice(idx[t + e] * 3, idx[t + e] * 3 + 3));
    const a = [0, 1, 2].map((d) => Math.max(0, Math.ceil((Math.min(T[0][d], T[1][d], T[2][d]) - BAND - lo[d]) / H))), b = [0, 1, 2].map((d) => Math.min(n[d] - 1, Math.floor((Math.max(T[0][d], T[1][d], T[2][d]) + BAND - lo[d]) / H)));
    for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) { const q = at(i, j, k), d = triDist(P(i, j, k), ...T); if (d < S[q]) S[q] = d; }
    // inside or outside: count the crossings of a ray along each axis; two of three axes decide
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, E = [1.3e-4, 2.7e-4], A = T.map((p) => [p[u] + E[0], p[v] + E[1]]);
      const area = (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[2][0] - A[0][0]) * (A[1][1] - A[0][1]); if (!area) continue;
      const r = (w, d) => [Math.max(0, Math.ceil((Math.min(A[0][w], A[1][w], A[2][w]) - lo[d]) / H)), Math.min(n[d] - 1, Math.floor((Math.max(A[0][w], A[1][w], A[2][w]) - lo[d]) / H))];
      const [u0, u1] = r(0, u), [v0, v1] = r(1, v);
      for (let iu = u0; iu <= u1; iu++) for (let iv = v0; iv <= v1; iv++) {
        const x = lo[u] + iu * H, y = lo[v] + iv * H;
        const w1 = ((x - A[0][0]) * (A[2][1] - A[0][1]) - (A[2][0] - A[0][0]) * (y - A[0][1])) / area, w2 = ((A[1][0] - A[0][0]) * (y - A[0][1]) - (x - A[0][0]) * (A[1][1] - A[0][1])) / area;
        if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
        const z = T[0][ax] + w1 * (T[1][ax] - T[0][ax]) + w2 * (T[2][ax] - T[0][ax]), c = [0, 0, 0]; c[u] = iu; c[v] = iv;
        for (c[ax] = Math.max(0, Math.ceil((z - lo[ax]) / H)); c[ax] < n[ax]; c[ax]++) votes[at(...c)] ^= 1 << ax;
      }
    }
  }
  for (let q = 0; q < S.length; q++) { const b = votes[q]; if ((b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) >= 2) S[q] = -S[q]; }
  return { name, S, n, P, at };
}
// closed surface where f < 0 (surface nets), f given the grid value of the bone and the position
function surface({ S, n, P, at }, f, cap) {
  const V = new Float32Array(S.length), edge = (i, j, k) => !i || !j || !k || i === n[0] - 1 || j === n[1] - 1 || k === n[2] - 1;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const q = at(i, j, k); V[q] = edge(i, j, k) ? BAND : f(S[q], ...P(i, j, k)); }
  const id = new Int32Array(S.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0; const s = [0, 0, 0];
    const E = (a, b) => { const x = V[at(i + a[0], j + a[1], k + a[2])], y = V[at(i + b[0], j + b[1], k + b[2])]; if (x < 0 === y < 0) return; const t = x / (x - y); for (let d = 0; d < 3; d++) s[d] += a[d] + t * (b[d] - a[d]); c++; };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { E([0, a, b], [1, a, b]); E([a, 0, b], [a, 1, b]); E([a, b, 0], [a, b, 1]); }
    if (c) { id[at(i, j, k)] = pos.length / 3; const o = P(i, j, k); pos.push(...o.map((v, d) => v + (s[d] / c) * H)); }
  }
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) for (let d = 0; d < 3; d++) {
    const e = [0, 0, 0]; e[d] = 1; const a = V[at(i, j, k)] < 0, b = V[at(i + e[0], j + e[1], k + e[2])] < 0; if (a === b) continue;
    const U = [0, 0, 0], W = [0, 0, 0]; U[(d + 1) % 3] = 1; W[(d + 2) % 3] = 1;
    const g = (p, q) => id[at(i - p * U[0] - q * W[0], j - p * U[1] - q * W[1], k - p * U[2] - q * W[2])], Q = [g(0, 0), g(1, 0), g(1, 1), g(0, 1)];
    if (!a) Q.reverse(); idx.push(Q[0], Q[1], Q[2], Q[0], Q[2], Q[3]);
  }
  // two light smoothing passes that do not shrink the shape
  const nb = Array.from({ length: pos.length / 3 }, () => new Set()); for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { nb[idx[t + e]].add(idx[t + (e + 1) % 3]); nb[idx[t + (e + 1) % 3]].add(idx[t + e]); }
  for (const w of [0.5, -0.52, 0.5, -0.52]) { const p = pos.slice(); nb.forEach((N, v) => { for (let d = 0; d < 3; d++) { let s = 0; for (const u of N) s += p[u * 3 + d]; pos[v * 3 + d] += w * (s / N.size - p[v * 3 + d]); } }); }
  const [out] = idx.length / 3 > cap ? MeshoptSimplifier.simplify(new Uint32Array(idx), new Float32Array(pos), 3, cap * 3, 1) : [idx];
  return reorder(pos, [...out]);
}

mkdirSync(OUT, { recursive: true });
const parts = [], chunks = []; let off = 0;
const add = (key, m) => { const { bytes, lo, step } = pack(m); parts.push({ n: key, v: m.pos.length / 3, i: m.idx.length, o: off, lo: lo.map((x) => +x.toFixed(3)), s: +step.toPrecision(7) }); chunks.push(bytes); off += bytes.length; };
for (const name of Object.keys(FILE)) {
  const F = field(name), ph = PHYSIS[name];
  add(`shaft:${name}`, surface(F, (s, x, y, z) => Math.max(s, ph(x, y, z) + 0.5), 5000));
  add(`cartilage:${name}`, surface(F, (s, x, y, z) => Math.max(s, -ph(x, y, z) + 0.5), 2600));
  for (const [key, [bone, c, r]] of Object.entries(CENTRES)) if (bone === name)
    add(`centre:${key}`, surface(F, (s, x, y, z) => smax(smax(s + 0.9, 1.4 - ph(x, y, z), 2), (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * Math.min(...r), 2), 700));
}
const gz = gzipSync(Buffer.concat(chunks), { level: 9 });
writeFileSync(join(OUT, "elbow.bin"), gz);
writeFileSync(join(OUT, "elbow.json"), JSON.stringify({ source: "BodyParts3D 4.0, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Divided and annotated by OrthoSG.", parts }));
for (const p of parts) console.log(p.n.padEnd(20), p.v, "vertices", p.i / 3, "triangles");
console.log((gz.length / 1024).toFixed(0), "KB");
