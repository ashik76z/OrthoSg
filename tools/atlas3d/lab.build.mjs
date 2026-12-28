// Builds the figures for /lab/draw-the-line from BodyParts3D 4.0 bones (CC BY 4.0): pictures, landmarks and 3D shapes from ONE geometry.
//   node tools/atlas3d/lab.build.mjs <data dir> <three package dir> <picture dir>
// Pictures are written as PNG to <picture dir>, then saved as WebP in lab/draw-the-line/bones (see README).
// WHAT IS REAL: the shape of every bone, and every landmark that is measured from an outline or a joint surface below.
// WHAT IS AN ILLUSTRATION: where the growth plates and the fracture cross the adult bone, and how each case is displaced.
// Everything here is in stage units (400 x 400), u right, v down, d towards the viewer.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pack, parseObj, reorder } from "./pack.mjs";
import { field, smax, surface, useSimplifier } from "./sdf.mjs";
import { render, png } from "./raster.mjs";

const [DATA, PKG, PICS, ONLY] = process.argv.slice(2), want = (id) => !ONLY || ONLY === id; // a fourth argument builds one figure, for trying things out
if (!PICS) { console.error("usage: lab.build.mjs <data dir> <three package dir> <picture dir>"); process.exit(1); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", ".."), OUT = join(ROOT, "lab", "draw-the-line", "bones");
const { MeshoptSimplifier } = await import(pathToFileURL(resolve(PKG, "examples/jsm/libs/meshopt_simplifier.module.js")));
await MeshoptSimplifier.ready; useSimplifier(MeshoptSimplifier);
mkdirSync(OUT, { recursive: true }); mkdirSync(PICS, { recursive: true });
const K = 2.5; // picture pixels per stage unit
const obj = (id) => parseObj(readFileSync(join(DATA, "obj", `${id}.obj`), "utf8"));
const map = ({ pos, idx }, f) => { const p = []; for (let i = 0; i < pos.length; i += 3) p.push(...f([pos[i], pos[i + 1], pos[i + 2]])); return { pos: p, idx }; };
const pts = ({ pos }) => { const r = []; for (let i = 0; i < pos.length; i += 3) r.push([pos[i], pos[i + 1], pos[i + 2]]); return r; };
const rad = (d) => (d * Math.PI) / 180, r1 = (x) => Math.round(x * 100) / 100, mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const spin = (c, deg, i, j) => { const C = Math.cos(rad(deg)), S = Math.sin(rad(deg)); return (p) => { const q = p.slice(), a = p[i] - c[i], b = p[j] - c[j]; q[i] = c[i] + a * C - b * S; q[j] = c[j] + a * S + b * C; return q; }; };
/** least-squares line through points: [point, unit direction] */
const line = (P) => { const m = [mean(P.map((p) => p[0])), mean(P.map((p) => p[1]))]; let a = 0, b = 0, c = 0; for (const p of P) { const x = p[0] - m[0], y = p[1] - m[1]; a += x * x; b += x * y; c += y * y; } const t = Math.atan2(2 * b, a - c) / 2; return [m, [Math.cos(t), Math.sin(t)]]; };
const at = ([m, d], t) => ({ x: r1(m[0] + d[0] * t), y: r1(m[1] + d[1] * t) });
const alpha = (m, flip, box = [0, 0, 400, 400]) => { const r = render(m, box, K, 1, { flip, mask: true }); return { ...r, on: (u, v) => { const x = Math.floor((u - box[0]) * K), y = Math.floor((v - box[1]) * K); return x >= 0 && y >= 0 && x < r.W && y < r.H && r.mask[y * r.W + x] === 1; } }; };

const figures = {}, meshes = [], t0 = Date.now();
/** add one figure: parts are { id, m, flip, mm, colour, front, look } in drawing order */
function figure(id, parts, data) {
  console.log(((Date.now() - t0) / 1000).toFixed(1) + " s", "figure", id, parts.map((p) => p.id + " " + [0, 1].map((k) => { const v = pts(p.m).map((q) => q[k]); return Math.round(Math.min(...v)) + ".." + Math.round(Math.max(...v)); }).join(" ")).join("; "));
  const shelf = []; let W = 0;
  for (const p of parts) {
    const P = pts(p.m), lo = [0, 1].map((k) => Math.max(-60, Math.floor(Math.min(...P.map((q) => q[k]))) - 2)), hi = [0, 1].map((k) => Math.min(460, Math.ceil(Math.max(...P.map((q) => q[k]))) + 2));
    p.box = [lo[0], lo[1], hi[0], hi[1]]; p.r = render(p.m, p.box, K, p.mm, p); shelf.push(p);
  }
  // one sheet per figure and look: pieces side by side in rows
  let x = 0, y = 0, row = 0; const max = 2000;
  for (const p of shelf) { if (x + p.r.W > max) { x = 0; y += row + 2; row = 0; } p.sx = x; p.sy = y; x += p.r.W + 2; row = Math.max(row, p.r.H); W = Math.max(W, x); }
  const H = y + row;
  for (const look of ["solid", "film"]) {
    const o = Buffer.alloc(W * H * 4);
    for (const p of shelf) { if (look === "film" && (p.kind === "near" || p.kind === "cartilage")) continue; const src = p.r[look]; for (let j = 0; j < p.r.H; j++) src.copy(o, ((p.sy + j) * W + p.sx) * 4, j * p.r.W * 4, (j + 1) * p.r.W * 4); }
    writeFileSync(join(PICS, `${id}-${look === "solid" ? "bone" : "film"}.png`), png(o, W, H));
  }
  figures[id] = { sheet: [W, H], k: K, parts: shelf.map((p) => ({ id: p.id, box: p.box, at: [p.sx, p.sy], ...(p.kind ? { kind: p.kind } : {}) })), ...data };
  for (const p of parts) {
    if (p.kind === "near") continue; let { pos, idx } = p.m;
    if (idx.length / 3 > 3200) idx = [...MeshoptSimplifier.simplify(new Uint32Array(idx), new Float32Array(pos), 3, 9600, 1)[0]];
    if (!p.flip) { idx = idx.slice(); for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]]; } // u, v, d is a left-handed frame: keep faces outward for the 3D view
    meshes.push({ n: `${id}:${p.id}`, m: reorder(pos, idx), kind: p.kind });
  }
}

// ---------- hip, left (the right limb mirrored): AP with the femur turned in so that its neck lies flat, as for a standard film ----------
if (want("hip")) {
  const HEAD = [-87.28, -78.94, 811.33], MM = 2.45, raw = obj("FJ3365"), P = pts(raw);
  let a = [-0.75, 0.1, -0.65];
  for (let i = 0; i < 25; i++) { const S = P.filter((p) => { const q = p.map((x, k) => x - HEAD[k]), t = q[0] * a[0] + q[1] * a[1] + q[2] * a[2]; return t > 24 && t < 36 && Math.hypot(...q.map((x, k) => x - t * a[k])) < 24; }); const c = [0, 1, 2].map((k) => (Math.min(...S.map((p) => p[k])) + Math.max(...S.map((p) => p[k]))) / 2 - HEAD[k]), l = Math.hypot(...c); a = c.map((x) => x / l); }
  const turn = -Math.atan2(a[1], -a[0]) * 180 / Math.PI; // brings the neck into the plane of the film
  const T = spin(HEAD, -turn, 0, 1), femur = map(raw, T), b = T(a.map((x, k) => HEAD[k] + 10 * x)).map((x, k) => (x - HEAD[k]) / 10);
  console.log("neck axis", a.map(r1), "turned by", r1(turn), "now", b.map(r1), "neck-shaft view angle", r1(Math.atan2(-b[2], -b[0]) * 180 / Math.PI));
  const V = ([x, y, z]) => [(-x + 4) * MM, (HEAD[2] - z) * MM + 165, (HEAD[1] - y) * MM];
  const F = field(femur, [[-160, -118, 700], [-60, -40, 842]]), along = (x, y, z) => (x - HEAD[0]) * b[0] + (y - HEAD[1]) * b[1] + (z - HEAD[2]) * b[2] - 6;
  const neck = map(surface(F, (s, x, y, z) => Math.max(s, 0.6 - along(x, y, z))), V), epi = map(surface(F, (s, x, y, z) => Math.max(s, along(x, y, z) + 0.6)), V);
  const pelvis = map(obj("FJ3152"), V), whole = map(femur, V);
  const c = V(HEAD), dir = [-b[0], -b[2]], dn = Math.hypot(...dir), ax = dir.map((x) => x / dn), n = [-ax[1], ax[0]]; // n points down and in, across the neck
  // upper and lower borders of the neck, read off its outline at each distance along the axis
  const A = alpha(whole, true), edge = (t, s) => { let k = 0; while (A.on(c[0] + ax[0] * t + n[0] * s * k, c[1] + ax[1] * t + n[1] * s * k) && k < 200) k += 0.2; return [c[0] + ax[0] * t + n[0] * s * k, c[1] + ax[1] * t + n[1] * s * k, k]; };
  const up = [], low = []; for (let t = 28; t <= 68; t += 2) up.push(edge(t, -1)); for (let t = 28; t <= 96; t += 4) low.push(edge(t, 1));
  const L = line(up); if (L[1][0] < 0) L[1] = L[1].map((x) => -x);
  const E = alpha(epi, true), ring = []; for (let i = 0; i < 48; i++) { const w = (i / 48) * 2 * Math.PI; let k = 70; const o = [c[0] - ax[0] * 18, c[1] - ax[1] * 18]; while (k > 0 && !E.on(o[0] + Math.cos(w) * k, o[1] + Math.sin(w) * k)) k -= 0.2; ring.push({ x: r1(o[0] + Math.cos(w) * k), y: r1(o[1] + Math.sin(w) * k) }); }
  // upper border of the obturator foramen: the hole in the outline of the pelvis, column by column
  const B = alpha(pelvis, true), hole = []; for (let u = 5; u < 230; u += 4) { let v = 390; while (v > 150 && !B.on(u, v)) v--; while (v > 150 && B.on(u, v)) v--; const floor = v; while (v > 150 && !B.on(u, v)) v -= 0.4; if (floor - v > 2 && v > 151 && floor > 215) hole.push([u, v]); }
  // Shenton's arc: two parabolas that share a point and a direction, fitted to the top of the foramen and the lower border of the neck
  hole.shift(); const Q = ([p, q, w], t) => [0, 1].map((k) => (1 - t) ** 2 * p[k] + 2 * (1 - t) * t * q[k] + t * t * w[k]), end = low.at(-1).slice(0, 2);
  const off = (P, q) => { const C = Array.from({ length: 41 }, (_, i) => Q(q, i / 40)); return P.reduce((s, p) => s + Math.min(...C.map((x) => (x[0] - p[0]) ** 2 + (x[1] - p[1]) ** 2)), 0) / P.length; };
  let best = { e: 1e9 };
  for (let jx = 150; jx <= 200; jx += 5) for (let jy = 184; jy <= 216; jy += 2) for (let sl = 0; sl <= 0.6; sl += 0.05) {
    let m = { e: 1e9 }, l = { e: 1e9 };
    for (let x = 90; x < jx - 8; x += 4) { const q = [hole[0], [x, jy - sl * (jx - x)], [jx, jy]], e = off(hole, q); if (e < m.e) m = { e, q }; }
    if (m.e < best.e) for (let x = jx + 8; x < 236; x += 4) { const q = [[jx, jy], [x, jy + sl * (x - jx)], end], e = off(low, q); if (e < l.e) l = { e, q }; }
    if (m.e + l.e < best.e) best = { e: m.e + l.e, m, l };
  }
  let nb = { e: 1e9 }; for (let x = 200; x < 245; x += 1.5) for (let y = 215; y < 285; y += 1.5) { const q = [low[0], [x, y], end], e = off(low, q); if (e < nb.e) nb = { e, q }; }
  const xy = (q) => q.map((p) => ({ x: r1(p[0]), y: r1(p[1]) }));
  console.log("foramen top", hole.length, "columns; Shenton arc sits", r1(Math.sqrt(best.m.e)), "and", r1(Math.sqrt(best.l.e)), "units (rms) from the two borders; neck border curve", r1(Math.sqrt(nb.e)));
  figure("hip", [{ id: "pelvis", m: pelvis, flip: true, mm: MM, colour: [196, 190, 176] }, { id: "neck", m: neck, flip: true, mm: MM }, { id: "epi", m: epi, flip: true, mm: MM, colour: [240, 214, 170] }],
    { neckTop: [at(L, -30), at(L, 30)], axis: { x: r1(ax[0]), y: r1(ax[1]) }, down: { x: r1(n[0]), y: r1(n[1]) }, head: { x: r1(c[0]), y: r1(c[1]), r: r1(22.82 * MM) }, epiphysis: ring, shenton: { medial: xy(best.m.q), lateral: xy(best.l.q), neckBorder: xy(nb.q) }, foramenTop: xy(hole), neckLow: xy(low) });
}

// ---------- elbow, right, true lateral with the forearm at 90 degrees ----------
const HU = obj("FJ3368"), RA = obj("FJ3349"), UL = obj("FJ3391"), CAP = [-229, -66.21, 1046.15], TRO = [-198.5, -71.2, 1041.72]; // centres of the capitellum and of the trochlea, fitted to their joint surfaces
if (want("ahl")) {
  const MM = 3, t1 = spin(CAP, Math.atan2(CAP[1] - TRO[1], TRO[0] - CAP[0]) * 180 / Math.PI, 0, 1), q = t1(TRO), t2 = spin(CAP, Math.atan2(CAP[2] - q[2], q[0] - CAP[0]) * 180 / Math.PI, 0, 2), T = (p) => t2(t1(p));
  console.log("joint axis after turning", T(TRO).map((x, k) => r1(x - CAP[k])));
  const V = ([x, y, z]) => [(CAP[1] - y) * MM + 150, (CAP[2] - z) * MM + 285, (-215 - x) * MM];
  const hum = map(HU, T), cut = (x, y, z) => z - 1065 - 0.35 * (y + 62), F = field(hum, [[-250, -100, 1020], [-165, -35, 1150]]);
  const shaft = map(surface(F, (s, x, y, z) => Math.max(s, 0.5 - cut(x, y, z))), V), distal = map(surface(F, (s, x, y, z) => Math.max(s, cut(x, y, z) + 0.5)), V);
  const A = alpha(shaft, false), front = []; for (let v = 20; v <= 185; v += 5) { let u = 398; while (u > 0 && !A.on(u, v)) u -= 0.2; front.push([u, v]); }
  const L = line(front), dev = Math.max(...front.map((p) => Math.abs((p[0] - L[0][0]) * L[1][1] - (p[1] - L[0][1]) * L[1][0]))); if (L[1][1] < 0) L[1] = L[1].map((x) => -x);
  console.log("anterior cortex leaves a straight line by at most", r1(dev), "units; angle", r1(Math.atan2(L[1][1], L[1][0]) * 180 / Math.PI));
  const U = pts(map(UL, T)).filter((p) => p[2] > 830 && p[2] < 990), ul = line(U.map((p) => [p[1], p[2]])); let ud = ul[1]; if (ud[1] > 0) ud = ud.map((x) => -x);
  const want = Math.atan2(-L[1][0], -L[1][1]) , have = Math.atan2(ud[1], ud[0]); // forearm forwards, square to the anterior cortex
  const flex = ((Math.PI - want - 0) , (180 / Math.PI) * (Math.PI + Math.atan2(L[1][0], L[1][1]) - ((have + 2 * Math.PI) % (2 * Math.PI)))), B = spin(CAP, flex, 1, 2);
  console.log("forearm bent by", r1(flex));
  const fore = (m) => map(map(m, (p) => B(T(p))), V), frac = V([0, -62, 1065]);
  figure("ahl", [{ id: "ulna", m: fore(UL), mm: MM, colour: [214, 206, 188] }, { id: "distal", m: distal, mm: MM, colour: [240, 214, 170] }, { id: "shaft", m: shaft, mm: MM }, { id: "radius", m: fore(RA), mm: MM }],
    { cortex: [at(L, -60), at(L, 75)], capitellum: { c: { x: 150, y: 285 }, r: r1(9.25 * MM) }, fracture: { x: r1(frac[0]), y: r1(frac[1]) } });
}

// ---------- elbow, left (the right mirrored), AP, with a growth plate drawn across the lateral condyle at the normal mean angle ----------
if (want("baumann")) {
  const MM = 2.2, t1 = spin(CAP, Math.atan2(CAP[1] - TRO[1], TRO[0] - CAP[0]) * 180 / Math.PI, 0, 1), t2 = spin(CAP, 10.35, 0, 2), T = (p) => t2(t1(p)), V = ([x, y, z]) => [(-215 - x) * MM + 200, (1045 - z) * MM + 285, -(y + 65) * MM];
  const hum = map(HU, T), A = alpha(map(hum, V), true), mids = []; for (let v = 6; v <= 175; v += 5) { let a = 0, b = 400; while (a < 400 && !A.on(a, v)) a += 0.2; while (b > 0 && !A.on(b, v)) b -= 0.2; mids.push([(a + b) / 2, v]); }
  const S = line(mids); if (S[1][1] < 0) S[1] = S[1].map((x) => -x);
  const tilt = Math.atan2(-S[1][0], S[1][1]) * 180 / Math.PI, m = Math.tan(rad(18 - tilt));
  console.log("shaft axis tilt on the film", r1(tilt), "growth plate slope", r1(m));
  const phys = (x, y, z) => smax(smax(1046.5 + m * Math.max(0, -212 - x) + 0.35 * Math.max(0, -67 - y) - z, 1046.5 - z, 1), 0.92 * (x + 190.5) - 0.38 * (z - 1053)), cut = (z) => z - 1069, F = field(hum, [[-250, -100, 1020], [-165, -35, 1185]]);
  const shaft = surface(F, (s, x, y, z) => Math.max(s, 0.5 - cut(z))), meta = surface(F, (s, x, y, z) => Math.max(s, cut(z) + 0.5, phys(x, y, z) + 0.5)), cart = surface(F, (s, x, y, z) => Math.max(s, 0.5 - phys(x, y, z)));
  const C0 = T([-230.5, -72.5, 1041]), cap = surface(F, (s, x, y, z) => smax(smax(s + 0.9, 1.4 - phys(x, y, z), 2), (Math.hypot((x - C0[0]) / 9.5, (y - C0[1]) / 9.5, (z - C0[2]) / 8.5) - 1) * 8.5, 2));
  const pa = V([-236, 0, 1046.5 + m * 24]), pb = V([-213, 0, 1046.5 + m * 1]), fr = V([-207, 0, 1069]);
  const list = [{ id: "ulna", m: map(map(UL, T), V), colour: [214, 206, 188] }, { id: "radius", m: map(map(RA, T), V) }, { id: "shaft", m: map(shaft, V) }, { id: "meta", m: map(meta, V) }, { id: "cart", m: map(cart, V), kind: "cartilage", colour: [169, 207, 216] }, { id: "cap", m: map(cap, V), kind: "centre", colour: [250, 178, 60] }];
  figure("baumann", list.map((p) => ({ ...p, flip: true, mm: MM })), { shaft: [at(S, -45), at(S, 70)], physis: [{ x: r1(pb[0]), y: r1(pb[1]) }, { x: r1(pa[0]), y: r1(pa[1]) }], fracture: { x: r1(fr[0]), y: r1(fr[1]) } });
}

// ---------- the six centres: the same pieces as the archived elbow ossification page ----------
if (want("critoe")) {
  const D = join(ROOT, "_archive", "atlas", "site", "elbow-ossification", "model"), { parts } = JSON.parse(readFileSync(join(D, "elbow.json"), "utf8")), buf = gunzipSync(readFileSync(join(D, "elbow.bin"))), MM = 3.1, M = {};
  for (const p of parts) {
    const pos = [], idx = [], io = p.o + p.v * 6; let top = 0;
    for (let a = 0; a < 3; a++) { let q = 0; for (let k = 0; k < p.v; k++) { const j = p.o + a * p.v + k, z = buf[j] | (buf[j + p.v * 3] << 8); q += (z >>> 1) ^ -(z & 1); pos[k * 3 + a] = p.lo[a] + q * p.s; } }
    for (let k = 0; k < p.i; k++) { const i = top - (buf[io + k] | (buf[io + p.i + k] << 8)); if (i === top) top++; idx.push(i); }
    M[p.n] = map({ pos, idx }, ([x, y, z]) => [(-210 - x) * MM + 200, (1045 - z) * MM + 215, -(y + 65) * MM]);
  }
  const NAME = { cap: "capitellum", rad: "radialHead", med: "medialEpicondyle", tro1: "trochlea", tro2: "trochlea2", olec: "olecranon", lat: "lateralEpicondyle" }, centres = {}, list = [];
  for (const b of ["ulna", "humerus", "radius"]) list.push({ id: b, m: M["shaft:" + b], colour: b === "ulna" ? [214, 206, 188] : undefined });
  for (const b of ["ulna", "humerus", "radius"]) list.push({ id: "cart-" + b, m: M["cartilage:" + b], kind: "cartilage", colour: [169, 207, 216] });
  for (const k of ["olec", "tro1", "tro2", "cap", "rad", "med", "lat"]) { const P = pts(M["centre:" + k]), e = [0, 1].map((a) => [Math.min(...P.map((p) => p[a])), Math.max(...P.map((p) => p[a]))]); list.push({ id: NAME[k], m: M["centre:" + k], kind: "centre", colour: [250, 178, 60] }); centres[NAME[k]] = { x: r1(mean(e[0])), y: r1(mean(e[1])), rx: r1((e[0][1] - e[0][0]) / 2), ry: r1((e[1][1] - e[1][0]) / 2) }; }
  figure("critoe", list.map((p) => ({ ...p, flip: true, mm: MM, ...(p.colour ? {} : { colour: [236, 224, 199] }) })), { centres });
}

// ---------- spine, T5 to L5, seen from the front: each vertebra squared up so that its endplates lie edge-on ----------
if (want("cobb")) {
  const ID = { T5: "FJ3169", T6: "FJ3171", T7: "FJ3173", T8: "FJ3174", T9: "FJ3175", T10: "FJ3154", T11: "FJ3155", T12: "FJ3156", L1: "FJ3157", L2: "FJ3159", L3: "FJ3162", L4: "FJ3165", L5: "FJ3168" }, parts = [], V = []; let prev = null;
  const plate = ({ pos, idx }, y1, s) => { // faces of the body that look up (s = 1) or down (s = -1)
    const F = []; for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((e) => pos.slice(idx[t + e] * 3, idx[t + e] * 3 + 3)), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n), g = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3); if (l > 1e-9 && s * n[2] / l > 0.8 && g[1] < y1 && Math.abs(g[0]) < 14) F.push({ g, n, l }); }
    const z = mean(F.map((f) => f.g[2])), S = F.filter((f) => Math.abs(f.g[2] - z) < 9), w = S.reduce((q, f) => q + f.l, 0); return { n: [0, 1, 2].map((k) => S.reduce((q, f) => q + f.n[k], 0) / w), g: [0, 1, 2].map((k) => S.reduce((q, f) => q + f.g[k] * f.l, 0) / w), S };
  };
  for (const [name, id] of Object.entries(ID)) {
    let m = obj(id); const y0 = Math.min(...pts(m).map((p) => p[1])), y1 = y0 + (name[0] === "L" ? 24 : 18), mid = Math.abs(mean([Math.min(...pts(m).map((p) => p[0])), Math.max(...pts(m).map((p) => p[0]))]));
    let up = plate(m, y1, 1), dn = plate(m, y1, -1); const gap = prev ? Math.hypot(...up.g.map((x, k) => x - prev[k])) : 0; prev = dn.g;
    for (let i = 0; i < 2; i++) { const c = up.g.map((x, k) => (x + dn.g[k]) / 2), nn = up.n.map((x, k) => x - dn.n[k]); m = map(m, spin(c, Math.atan2(nn[0], nn[2]) * 180 / Math.PI, 0, 2)); m = map(m, spin(c, Math.atan2(nn[1], nn[2]) * 180 / Math.PI, 1, 2)); const far = Math.min(...pts(m).map((p) => p[1])) + (name[0] === "L" ? 24 : 18); up = plate(m, far, 1); dn = plate(m, far, -1); }
    const c = up.g.map((x, k) => (x + dn.g[k]) / 2), back = c[1] + (name[0] === "L" ? 17 : 14), M = map(m, ([x, y, z]) => [x - c[0], c[2] - z, c[1] - y]);
    const side = (pl, s) => { const P = pts(M).filter((p) => p[2] > c[1] - back && Math.abs(p[1] - (c[2] - pl.g[2])) < 3.5); const l = Math.min(...P.map((p) => p[0])), h = Math.max(...P.map((p) => p[0])), sl = -(pl.n[0] / pl.n[2]), y = c[2] - pl.g[2], g = pl.g[0] - c[0]; return [{ x: r1(l + 1), y: r1(y - sl * (l + 1 - g)) }, { x: r1(h - 1), y: r1(y - sl * (h - 1 - g)) }]; };
    V.push({ name, gap: r1(gap), sup: side(up), inf: side(dn) });
    parts.push({ id: name, m: M, mm: 1 }, { id: name + "f", m: M, mm: 1, kind: "near", near: c[1] - back });
  }
  figure("cobb", parts, { vertebrae: V }); for (const v of V) console.log(v.name, "gap", v.gap, JSON.stringify(v.sup), JSON.stringify(v.inf));
}

// ---------- hip pinning (archived simulator): head, femur and socket in the simulator's own frame (head centre at 0, x lateral, y up, z forward, head radius 22) ----------
if (want("pin")) {
  const HEAD = [-87.28, -78.94, 811.33], K0 = 22 / 22.82, C = Math.cos(rad(17.03)), S = Math.sin(rad(17.03)); // the neck is brought from 45.84 to 28.81 degrees below horizontal, as if the leg were abducted 17 degrees
  const T = spin(HEAD, 3.76, 0, 1), V = ([x, y, z]) => { const a = (HEAD[0] - x) * K0, b = (z - HEAD[2]) * K0; return [a * C - b * S, a * S + b * C, (HEAD[1] - y) * K0]; };
  const femur = map(obj("FJ3365"), T), F = field(femur, [[-175, -118, 700], [-60, -40, 842]]), n0 = [1, -0.55, 0].map((x) => x / Math.hypot(1, 0.55));
  const along = (x, y, z) => { const p = V([x, y, z]); return (p[0] * n0[0] + p[1] * n0[1] - 8) / K0; }; // the growth plate is 8 mm from the centre, square to the neck
  const pel = obj("FJ3152"), P = field(pel, [[-130, -118, 765], [-45, -30, 860]]), socket = surface(P, (d, x, y, z) => Math.max(d, Math.hypot(x - HEAD[0], y - HEAD[1], z - HEAD[2]) - 40));
  const set = [["epi", surface(F, (d, x, y, z) => Math.max(d, along(x, y, z) + 0.3))], ["femur", surface(F, (d, x, y, z) => Math.max(d, 0.3 - along(x, y, z)))], ["socket", socket]];
  const bin = [], list = []; let off = 0;
  for (const [n, m0] of set) {
    const m1 = map(m0, V), idx = [...MeshoptSimplifier.simplify(new Uint32Array(m1.idx), new Float32Array(m1.pos), 3, 7200, 1)[0]]; for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]]; // mirrored, so turn the faces outward again
    const m = reorder(m1.pos, idx), { bytes, lo, step } = pack(m), e = [0, 1, 2].map((k) => { const v = pts(m).map((p) => p[k]); return [Math.round(Math.min(...v)), Math.round(Math.max(...v))].join(".."); });
    console.log("pin", n, m.idx.length / 3, "triangles", e.join("  ")); list.push({ n, v: m.pos.length / 3, i: m.idx.length, o: off, lo: lo.map((x) => +x.toFixed(2)), s: +step.toPrecision(7) }); bin.push(bytes); off += bytes.length;
  }
  writeFileSync(join(ROOT, "_archive", "scfe-pinning", "site", "bones.bin"), gzipSync(Buffer.concat(bin), { level: 9 }));
  writeFileSync(join(ROOT, "_archive", "scfe-pinning", "site", "bones.json"), JSON.stringify({ source: "BodyParts3D 4.0, \u00a9 The Database Center for Life Science licensed under CC Attribution 4.0 International. Posed, divided and scaled by OrthoSG.", parts: list }));
}

const marks = JSON.stringify(figures);
writeFileSync(join(PICS, `figures${ONLY ? "-" + ONLY : ""}.json`), JSON.stringify(figures)); if (ONLY) process.exit(0);
const bin = [], list = []; let off = 0;
for (const { n, m, kind } of meshes) { const { bytes, lo, step } = pack(m); list.push({ n, v: m.pos.length / 3, i: m.idx.length, o: off, lo: lo.map((x) => +x.toFixed(2)), s: +step.toPrecision(7), ...(kind ? { kind } : {}) }); bin.push(bytes); off += bytes.length; }
writeFileSync(join(ROOT, "lab", "draw-the-line", "landmarks.js"), `'use strict';
// Written by tools/atlas3d/lab.build.mjs: where each bone picture sits on the 400-unit stage and the landmarks measured from the same bones. Do not edit by hand.
(function (root) {
  const api = ${marks};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_FIGURES = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
`);
const gz = gzipSync(Buffer.concat(bin), { level: 9 }); writeFileSync(join(OUT, "bones.bin"), gz);
writeFileSync(join(OUT, "bones.json"), JSON.stringify({ source: "BodyParts3D 4.0, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Posed, divided and annotated by OrthoSG.", parts: list }));
for (const [k, f] of Object.entries(figures)) console.log(k, f.sheet.join(" x "), f.parts.length, "pieces"); console.log("3D shapes", (gz.length / 1024).toFixed(0), "KB");
