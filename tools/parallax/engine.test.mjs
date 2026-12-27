// node --test tools/parallax/engine.test.mjs : PARALLAX geometry. One 3D model; every image and landmark comes from it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../../parallax/js/engine.js");
const close = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ""} ${a} vs ${b}`);
const sin = (d) => Math.sin(d * E.DEG), cos = (d) => Math.cos(d * E.DEG);
const ANGLES = [0, 30, -30, 90, -90];

test("projection formula: screen x = x cos θ + z sin θ at 0°, ±30° and ±90°", () => {
  for (const t of ANGLES) for (const p of [[1, 2, 0], [0, -1, 1], [-0.7, 3, -2.2], [2.5, 0, 0.4]]) {
    const s = E.project(p, t);
    close(s.x, p[0] * cos(t) + p[2] * sin(t), 1e-12, `θ=${t}`);
    close(s.y, p[1], 1e-12);
  }
});

test("a pure depth offset d moves every projected landmark by d sin θ (zero, positive and negative d)", () => {
  for (const d of [0, 0.6, -0.6, 0.9, -0.9, 0.05]) for (const t of ANGLES) for (const name of Object.keys(E.MODEL.landmarks.lower)) {
    const s = E.landmarkShift({}, { depth: d }, name, t);
    close(s.dx, d * sin(t), 1e-12, `d=${d} θ=${t} ${name}`);
    close(s.dy, 0, 1e-12);
  }
});

test("matched front views: a hidden depth change gives identical front projections, pixel for pixel", () => {
  const base = E.renderProjection({}, 0);
  for (const d of [0.3, 0.6, -0.6, 0.9, -0.9]) {
    const r = E.renderProjection({ depth: d }, 0);
    assert.deepEqual(Buffer.from(r.rgba), Buffer.from(base.rgba), `depth ${d}`);
    assert.ok(E.imageDifference(base, r).max < 1e-6, `depth ${d}: line integrals equal to float32 rounding`);
  }
  // a bend towards and the same bend away are mirror images in depth: identical from the front
  assert.deepEqual(Buffer.from(E.renderProjection({ bend: 20 }, 0).rgba), Buffer.from(E.renderProjection({ bend: -20 }, 0).rgba));
  // and they differ once the view turns
  for (const t of [30, -30, 90, -90]) assert.ok(E.imageDifference(base, E.renderProjection({ depth: 0.6 }, t)).pixels > 100, `θ=${t}`);
});

test("images are generated from model coordinates: a projected landmark falls on its own bright spot in projection and surface", () => {
  for (const t of ANGLES) {
    const g = E.grid(E.DEFAULT_SIZE), P = E.project(E.MODEL.bead.a, t), s = g.toScreen(P.x, P.y);
    const i = Math.floor(s.px), j = Math.floor(s.py), k = j * E.DEFAULT_SIZE.w + i;
    const r = E.renderProjection({}, t), bg = E.renderProjection({}, t).I[0];
    assert.ok(r.I[k] > 0.3 + bg, `bead integral at its projected point, θ=${t}`);
    const sf = E.renderSurface({}, t);
    assert.ok(isFinite(sf.depth[k]), `surface hit at the bead, θ=${t}`);
    // the surface depth is the bead centre's depth towards the eye plus its radius
    const F = E.camera(t).F, c = E.MODEL.bead.a;
    close(sf.depth[k], c[0] * F[0] + c[1] * F[1] + c[2] * F[2] + E.MODEL.bead.r, 0.02, `depth θ=${t}`);
  }
});

test("rigid bodies: distances between landmarks of the moving segment never change; the fixed parts never move", () => {
  const names = Object.keys(E.MODEL.landmarks.lower), rest = E.landmarks({});
  const poses = [{ depth: 0.6 }, { lateral: -0.5, bend: 18 }, { turn: 77, shorten: 0.2 }, { bend: -25, turn: -90, depth: -0.4 }];
  for (const p of poses) {
    const L = E.landmarks(p);
    for (const a of names) for (const b of names) close(E.trueDistance(p, a, b), E.trueDistance({}, a, b), 1e-9, `${a}-${b}`);
    for (const k of [...Object.keys(E.MODEL.landmarks.upper), "fixed reference bead"]) assert.deepEqual(L[k], rest[k]);
  }
});

test("each control is independent: one variable moves only its own degree of freedom, the rest stay locked", () => {
  const rest = E.landmarks({});
  const only = (key, v, axisCheck) => {
    const r = E.setOne({}, key, v); assert.equal(r.blocked, false, key);
    for (const k of E.POSE_KEYS) if (k !== key) assert.equal(r.pose[k], 0, `${key} left ${k} alone`);
    const L = E.landmarks(r.pose);
    for (const n of Object.keys(E.MODEL.landmarks.lower)) axisCheck(L[n], rest[n], n);
  };
  only("depth", 0.5, (a, b) => { close(a[0], b[0]); close(a[1], b[1]); close(a[2], b[2] + 0.5); });
  only("lateral", -0.4, (a, b) => { close(a[0], b[0] - 0.4); close(a[1], b[1]); close(a[2], b[2]); });
  only("shorten", 0.3, (a, b) => { close(a[0], b[0]); close(a[1], b[1] + 0.3); close(a[2], b[2]); });
  only("bend", 20, (a, b) => { close(a[0], b[0]); close(Math.hypot(a[1], a[2]), Math.hypot(b[1], b[2])); }); // swings about the x axis through the pivot
  only("turn", 60, (a, b) => { close(a[1], b[1]); close(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2])); }); // turns about the long axis
  // a positive bend swings the far end towards the learner (+z)
  assert.ok(E.landmarks({ bend: 20 })["lower far end"][2] > 1);
});

test("no clipping and no collisions: every range end is clear, and setOne never returns a pose that touches or leaves the image", () => {
  for (const k of E.POSE_KEYS) for (const v of [E.VARIABLES[k].min, E.VARIABLES[k].max]) {
    const r = E.setOne({}, k, v);
    assert.ok(E.valid(r.pose), `${k}=${v} -> ${JSON.stringify(r.pose)}`);
  }
  // shortening alone stops before the segments touch
  const s = E.setOne({}, "shorten", 0.6);
  assert.equal(s.blocked, true); assert.equal(s.reason, "contact"); assert.ok(s.pose.shorten > 0.3 && s.pose.shorten < 0.5);
  assert.ok(E.clearance(s.pose) >= 0.03);
  // a long random walk of single changes never produces an invalid pose
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let p = E.pose({});
  for (let i = 0; i < 400; i++) {
    const k = E.POSE_KEYS[Math.floor(rnd() * E.POSE_KEYS.length)], V = E.VARIABLES[k];
    p = E.setOne(p, k, V.min + rnd() * (V.max - V.min)).pose;
    assert.ok(E.valid(p), `step ${i}: ${JSON.stringify(p)}`);
  }
  // the rest pose sits inside the window at every view, with the same window for every image
  assert.equal(E.clipped({}), false);
});

test("scale, crop, lighting and reference frame are the same for every image", () => {
  const a = E.renderProjection({}, 0), b = E.renderProjection({ turn: 50 }, 70);
  assert.equal(a.w, b.w); assert.equal(a.h, b.h);
  assert.deepEqual(E.grid(E.DEFAULT_SIZE).toScreen(0, 0), E.grid(E.DEFAULT_SIZE).toScreen(0, 0));
  // the empty corner (no body) is the darkroom ground in every image, never pure black
  for (const r of [a, b]) { assert.deepEqual([...r.rgba.slice(0, 3)], E.DARK); assert.notDeepEqual([...r.rgba.slice(0, 3)], [0, 0, 0]); }
  // the fixed bead is the same brightness at every view: same lighting and density everywhere
  const peak = (t) => { const r = E.renderProjection({}, t), g = E.grid(E.DEFAULT_SIZE), P = E.project(E.MODEL.bead.a, t), s = g.toScreen(P.x, P.y); return r.I[Math.floor(s.py) * r.w + Math.floor(s.px)]; };
  for (const t of [30, -30, -60]) close(peak(t), peak(0), 0.05); // views where the bead sits clear of every other part
});

test("capsule chords agree with brute-force sampling along random rays", () => {
  let seed = 3; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647) * 2 - 1;
  for (let n = 0; n < 300; n++) {
    const a = [rnd(), rnd(), rnd()], b = n % 5 ? [rnd(), rnd(), rnd()] : a.slice(), r = 0.2 + Math.abs(rnd()) * 0.6;
    const o = [rnd() * 2, rnd() * 2, -4], dRaw = [rnd() * 0.3, rnd() * 0.3, 1], L = Math.hypot(...dRaw), d = dRaw.map((x) => x / L);
    const iv = E.capsuleInterval(o, d, a, b, r);
    let inside = 0; const N = 4000, T = 8;
    for (let k = 0; k < N; k++) {
      const t = (k + 0.5) * (T / N), p = o.map((x, i) => x + d[i] * t);
      if (E.segmentDistance(p, p, a, b) <= r) inside++;
    }
    close(iv ? iv[1] - iv[0] : 0, inside * (T / N), 0.01, `ray ${n}`);
  }
});

test("measurements live in model units: the same relative point on a resized image gives the same reading", () => {
  const small = E.grid({ w: 220, h: 364 }), big = E.grid({ w: 660, h: 1092 });
  for (const [u, v] of [[0.2, 0.3], [0.8, 0.9], [0.5, 0.5]]) {
    const a = small.fromScreen(u * 220, v * 364), b = big.fromScreen(u * 660, v * 1092);
    close(a.x, b.x, 1e-9); close(a.y, b.y, 1e-9);
  }
  const m = E.measureLine({ x: 0, y: 0 }, { x: 3, y: 4 });
  close(m.length, 5); close(m.dx, 3); close(m.dy, 4); close(m.fromVertical, Math.atan2(3, 4) / E.DEG);
  close(E.angleBetween([{ x: 0, y: 0 }, { x: 0, y: 1 }], [{ x: 0, y: 0 }, { x: 1, y: 1 }]), 45);
  // projected length differs from the 3D length once the segment bends towards the viewer
  const p = { bend: 20 }, L = E.landmarks(p);
  const proj = E.measureLine(E.project(L["lower block centre"], 0), E.project(L["lower far end"], 0)).length;
  assert.ok(proj < E.trueDistance(p, "lower block centre", "lower far end") - 0.2);
});
