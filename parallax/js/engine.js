/* PARALLAX engine: one synthetic 3D model, one set of transforms, every image generated from model coordinates.
   No libraries, no network, no storage. Runs in the browser (window.Parallax.engine) and under Node (require).

   Axes (right-handed, model units "u", uncalibrated):
     x  the learner's right in the front view
     y  up, along the upper segment
     z  towards the learner in the front view (depth)
   Origin: the joint pivot, the centre of the gap between the two segments. It is also the pivot for bend and turn.

   Camera: orthographic, orbiting the y axis by the viewing angle theta.
     screen right  R = ( cos t, 0, sin t )
     screen up     U = ( 0, 1, 0 )
     towards eye   F = ( -sin t, 0, cos t )
     so a point p lands at screen x = x cos t + z sin t, screen y = y (the brief's formula).
     theta > 0 takes the camera round to the model's -x side; at +90 degrees depth (+z) reads as screen right.

   Lower segment transform, applied in this order to each local point q:
     world = T(lateral, shortening, depth) . Rx(bend) . Ry(turn) . q
     turn  (axial rotation) about the lower segment's own long axis (local y);
     bend  (angulation) about the x axis through the pivot; positive bend swings the far end towards the learner;
     then translation: lateral along x, shortening along +y (towards the upper segment), depth along +z.
   The upper segment, its sleeve and the reference bead never move.

   Projection: each pixel is a ray along F. For every capsule the ray's entry and exit are found analytically
   (capsules are convex), parts of one rigid body are merged as a union, and the line integral
     I = sum over bodies of  rho_shell * |union of outer chords| + (rho_core - rho_shell) * |union of core chords|
   becomes brightness 1 - exp(-k I) on the darkroom ground. Bodies never intersect (see collides), so moving a body
   along the ray leaves every line integral, and so the image, unchanged.
   Surface: the same rays, nearest outer hit, Lambert shading with the light fixed to the camera.
   Limitations: schematic shapes, not anatomy; no beam divergence, scatter, blur, noise or growth; one bend plane. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.Parallax = root.Parallax || {}; root.Parallax.engine = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const VERSION = "parallax-engine/1.0.0";
  const DEG = Math.PI / 180;

  // ---- vectors -------------------------------------------------------------------------------------------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.sqrt(dot(a, a));
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // ---- the schematic model ---------------------------------------------------------------------------------
  // Each part is a capsule (segment a-b swept by radius r) with an optional core of radius ri.
  const MODEL = Object.freeze({
    id: "schematic-elbow",
    version: "1.0.0",
    label: "Schematic model",
    units: "model units (u), not calibrated to any real size",
    density: { shell: 1.0, core: 0.22, sleeve: 0.07, bead: 2.4 },
    upper: [
      { name: "upper shaft", a: [0, 0.95, 0], b: [0, 6.3, 0], r: 0.55, ri: 0.3 },
      { name: "upper end", a: [-0.95, 0.72, 0], b: [0.95, 0.72, 0], r: 0.4, ri: 0.2 },
    ],
    lower: [
      { name: "lower block", a: [-0.62, -0.47, 0], b: [0.5, -0.47, 0], r: 0.3, ri: 0.13 },
      { name: "lower bar, right", a: [0.36, -0.55, 0], b: [0.24, -6.1, 0], r: 0.34, ri: 0.18 },
      { name: "lower bar, left", a: [-0.46, -0.6, 0], b: [-0.34, -6.1, 0], r: 0.3, ri: 0.15 },
    ],
    upperSleeve: [{ name: "upper sleeve", a: [0, 0.3, 0], b: [0, 6.8, 0], r: 1.55 }],
    lowerSleeve: [{ name: "lower sleeve", a: [0, -0.3, 0], b: [0, -6.4, 0], r: 1.3 }],
    bead: { name: "fixed reference bead", a: [-2.6, 5.3, 1.2], b: [-2.6, 5.3, 1.2], r: 0.2 },
    landmarks: {
      upper: { "upper centre": [0, 3.5, 0], "upper end centre": [0, 0.72, 0] },
      lower: { "lower centre": [0, -3.2, 0], "lower block centre": [-0.06, -0.47, 0], "lower far end": [-0.05, -6.1, 0], "lower bar, right, far end": [0.24, -6.1, 0] },
    },
    window: { xmin: -4.4, xmax: 4.4, ymin: -7.4, ymax: 7.0 },
  });

  // One variable at a time. Ranges keep every part inside the window at every view and every body apart.
  const VARIABLES = Object.freeze({
    theta: { label: "Viewpoint", unit: "°", min: -90, max: 90, step: 1, kind: "view" },
    depth: { label: "Depth", unit: "u", min: -0.9, max: 0.9, step: 0.05, kind: "pose" },
    lateral: { label: "Lateral shift", unit: "u", min: -0.9, max: 0.9, step: 0.05, kind: "pose" },
    bend: { label: "Bend (angulation)", unit: "°", min: -25, max: 25, step: 1, kind: "pose" },
    turn: { label: "Axial rotation", unit: "°", min: -90, max: 90, step: 1, kind: "pose" },
    shorten: { label: "Shortening", unit: "u", min: 0, max: 0.6, step: 0.05, kind: "pose" },
  });
  const POSE_KEYS = ["depth", "lateral", "bend", "turn", "shorten"];
  const REST = Object.freeze({ depth: 0, lateral: 0, bend: 0, turn: 0, shorten: 0 });
  const pose = (p) => Object.assign({}, REST, p || {});

  // ---- transforms ---------------------------------------------------------------------------------------------
  function lowerMatrix(p) {
    const P = pose(p), b = P.bend * DEG, t = P.turn * DEG;
    const cb = Math.cos(b), sb = Math.sin(b), ct = Math.cos(t), st = Math.sin(t);
    // Ry(turn): x' = x cos + z sin, z' = -x sin + z cos ; Rx(bend): y' = y cos + z sin, z' = -y sin + z cos
    const ry = [[ct, 0, st], [0, 1, 0], [-st, 0, ct]];
    const rx = [[1, 0, 0], [0, cb, sb], [0, -sb, cb]];
    const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => rx[i][0] * ry[0][j] + rx[i][1] * ry[1][j] + rx[i][2] * ry[2][j]));
    return { m, t: [P.lateral, P.shorten, P.depth] };
  }
  const apply = (M, q) => [
    M.m[0][0] * q[0] + M.m[0][1] * q[1] + M.m[0][2] * q[2] + M.t[0],
    M.m[1][0] * q[0] + M.m[1][1] * q[1] + M.m[1][2] * q[2] + M.t[1],
    M.m[2][0] * q[0] + M.m[2][1] * q[1] + M.m[2][2] * q[2] + M.t[2],
  ];
  const IDENTITY = { m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] };
  const placeParts = (parts, M) => parts.map((s) => Object.assign({}, s, { a: apply(M, s.a), b: apply(M, s.b) }));

  // The scene for one model in one pose, in world coordinates.
  function scene(p) {
    const M = lowerMatrix(p);
    return {
      bodies: [
        { name: "upper segment", kind: "bone", parts: placeParts(MODEL.upper, IDENTITY) },
        { name: "lower segment", kind: "bone", parts: placeParts(MODEL.lower, M) },
        { name: "upper sleeve", kind: "sleeve", parts: placeParts(MODEL.upperSleeve, IDENTITY) },
        { name: "lower sleeve", kind: "sleeve", parts: placeParts(MODEL.lowerSleeve, M) },
        { name: "reference bead", kind: "bead", parts: [Object.assign({}, MODEL.bead)] },
      ],
    };
  }

  function landmarks(p) {
    const M = lowerMatrix(p), out = {};
    for (const [k, v] of Object.entries(MODEL.landmarks.upper)) out[k] = v.slice();
    for (const [k, v] of Object.entries(MODEL.landmarks.lower)) out[k] = apply(M, v);
    out["fixed reference bead"] = MODEL.bead.a.slice();
    return out;
  }

  // ---- projection ---------------------------------------------------------------------------------------------------
  function camera(thetaDeg) {
    const t = thetaDeg * DEG, c = Math.cos(t), s = Math.sin(t);
    return { R: [c, 0, s], U: [0, 1, 0], F: [-s, 0, c] };
  }
  // the brief's formula, and its vertical companion
  const project = (pt, thetaDeg) => ({ x: pt[0] * Math.cos(thetaDeg * DEG) + pt[2] * Math.sin(thetaDeg * DEG), y: pt[1] });

  // entry and exit of the line o + t d (d unit length) through a capsule, or null
  function capsuleInterval(o, d, a, b, r) {
    const ba = sub(b, a), L = len(ba), oa = sub(o, a);
    let lo = Infinity, hi = -Infinity;
    const sphere = (c) => {
      const oc = sub(o, c), B = dot(oc, d), C = dot(oc, oc) - r * r, h = B * B - C;
      if (h < 0) return;
      const s = Math.sqrt(h);
      lo = Math.min(lo, -B - s); hi = Math.max(hi, -B + s);
    };
    sphere(a);
    if (L > 1e-12) {
      sphere(b);
      const u = mul(ba, 1 / L), du = dot(d, u), ou = dot(oa, u);
      const q0 = sub(oa, mul(u, ou)), q1 = sub(d, mul(u, du));
      const A = dot(q1, q1), Bq = 2 * dot(q0, q1), C = dot(q0, q0) - r * r;
      let c0 = -Infinity, c1 = Infinity;
      if (A < 1e-12) { if (C > 0) { c0 = 1; c1 = 0; } }
      else { const h = Bq * Bq - 4 * A * C; if (h < 0) { c0 = 1; c1 = 0; } else { const s = Math.sqrt(h); c0 = (-Bq - s) / (2 * A); c1 = (-Bq + s) / (2 * A); } }
      if (c0 <= c1) {
        let s0 = -Infinity, s1 = Infinity;
        if (Math.abs(du) < 1e-12) { if (ou < 0 || ou > L) { s0 = 1; s1 = 0; } }
        else { const t0 = (0 - ou) / du, t1 = (L - ou) / du; s0 = Math.min(t0, t1); s1 = Math.max(t0, t1); }
        const e0 = Math.max(c0, s0), e1 = Math.min(c1, s1);
        if (e0 <= e1) { lo = Math.min(lo, e0); hi = Math.max(hi, e1); }
      }
    }
    return lo <= hi ? [lo, hi] : null;
  }
  // total length of a union of intervals
  function unionLength(iv) {
    if (!iv.length) return 0;
    if (iv.length === 1) return iv[0][1] - iv[0][0];
    iv.sort((p, q) => p[0] - q[0]);
    let total = 0, [s, e] = iv[0];
    for (let i = 1; i < iv.length; i++) { const [a, b] = iv[i]; if (a > e) { total += e - s; s = a; e = b; } else if (b > e) e = b; }
    return total + e - s;
  }

  const DEFAULT_SIZE = { w: 220, h: 364 };
  function grid(size) {
    const W = MODEL.window, w = size.w, h = size.h;
    const scale = Math.min(w / (W.xmax - W.xmin), h / (W.ymax - W.ymin));
    const cx = (W.xmin + W.xmax) / 2, cy = (W.ymin + W.ymax) / 2;
    return { w, h, scale, toScreen: (x, y) => ({ px: w / 2 + (x - cx) * scale, py: h / 2 - (y - cy) * scale }), fromScreen: (px, py) => ({ x: cx + (px - w / 2) / scale, y: cy - (py - h / 2) / scale }) };
  }

  // bounding box of a capsule's projection, used to skip rays that cannot hit it
  function screenBox(part, thetaDeg) {
    const A = project(part.a, thetaDeg), B = project(part.b, thetaDeg), r = part.r;
    return { x0: Math.min(A.x, B.x) - r, x1: Math.max(A.x, B.x) + r, y0: Math.min(A.y, B.y) - r, y1: Math.max(A.y, B.y) + r };
  }

  const DARK = [8, 25, 35]; // --osg-dark, never pure black
  const K = 1.5;
  // Simulated projection: returns { w, h, I (line integrals), rgba }
  function renderProjection(p, thetaDeg, size) {
    const sz = size || DEFAULT_SIZE, g = grid(sz), cam = camera(thetaDeg), S = scene(p), dn = MODEL.density;
    const prepared = S.bodies.map((body) => ({
      body,
      rho: body.kind === "bone" ? dn.shell : body.kind === "bead" ? dn.bead : dn.sleeve,
      parts: body.parts.map((pt) => ({ pt, box: screenBox(pt, thetaDeg) })),
    }));
    const I = new Float32Array(sz.w * sz.h), rgba = new Uint8ClampedArray(sz.w * sz.h * 4);
    const outer = [], core = [];
    for (let j = 0; j < sz.h; j++) for (let i = 0; i < sz.w; i++) {
      const s = g.fromScreen(i + 0.5, j + 0.5);
      const o = add(mul(cam.R, s.x), mul(cam.U, s.y)); // the ray passes through the plane containing the y axis
      let total = 0;
      for (const B of prepared) {
        outer.length = 0; core.length = 0;
        for (const { pt, box } of B.parts) {
          if (s.x < box.x0 || s.x > box.x1 || s.y < box.y0 || s.y > box.y1) continue;
          const iv = capsuleInterval(o, cam.F, pt.a, pt.b, pt.r);
          if (!iv) continue;
          outer.push(iv);
          if (pt.ri) { const ic = capsuleInterval(o, cam.F, pt.a, pt.b, pt.ri); if (ic) core.push(ic); }
        }
        if (!outer.length) continue;
        total += B.rho * unionLength(outer);
        if (core.length) total += (dn.core - dn.shell) * unionLength(core);
      }
      const k = j * sz.w + i;
      I[k] = total;
      const v = 1 - Math.exp(-K * total);
      rgba[4 * k] = DARK[0] + (236 - DARK[0]) * v;
      rgba[4 * k + 1] = DARK[1] + (240 - DARK[1]) * v;
      rgba[4 * k + 2] = DARK[2] + (238 - DARK[2]) * v;
      rgba[4 * k + 3] = 255;
    }
    return { w: sz.w, h: sz.h, I, rgba };
  }

  // Surface view: same rays, nearest outer surface of bones and bead, light fixed to the camera.
  function renderSurface(p, thetaDeg, size) {
    const sz = size || DEFAULT_SIZE, g = grid(sz), cam = camera(thetaDeg), S = scene(p);
    const light = norm(add(add(mul(cam.R, -0.45), mul(cam.U, 0.55)), mul(cam.F, 0.7)));
    const solid = S.bodies.filter((b) => b.kind !== "sleeve").flatMap((b) => b.parts.map((pt) => ({ pt, box: screenBox(pt, thetaDeg), tone: b.kind === "bead" ? [196, 150, 112] : b.name === "upper segment" ? [208, 214, 210] : [190, 205, 214] })));
    const depthBuf = new Float32Array(sz.w * sz.h), rgba = new Uint8ClampedArray(sz.w * sz.h * 4);
    const far = 50, dir = mul(cam.F, -1);
    for (let j = 0; j < sz.h; j++) for (let i = 0; i < sz.w; i++) {
      const s = g.fromScreen(i + 0.5, j + 0.5);
      const o = add(add(mul(cam.R, s.x), mul(cam.U, s.y)), mul(cam.F, far));
      let best = Infinity, hit = null;
      for (const P of solid) {
        if (s.x < P.box.x0 || s.x > P.box.x1 || s.y < P.box.y0 || s.y > P.box.y1) continue;
        const iv = capsuleInterval(o, dir, P.pt.a, P.pt.b, P.pt.r);
        if (iv && iv[0] < best) { best = iv[0]; hit = P; }
      }
      const k = j * sz.w + i;
      if (!hit) { depthBuf[k] = Infinity; rgba.set([DARK[0] + 9, DARK[1] + 12, DARK[2] + 14, 255], 4 * k); continue; }
      const x = add(o, mul(dir, best)), a = hit.pt.a, ba = sub(hit.pt.b, a), bb = dot(ba, ba);
      const h = bb > 1e-12 ? Math.max(0, Math.min(1, dot(sub(x, a), ba) / bb)) : 0;
      const n = norm(sub(x, add(a, mul(ba, h))));
      const lam = 0.22 + 0.78 * Math.max(0, dot(n, light));
      depthBuf[k] = far - best;
      rgba.set([hit.tone[0] * lam, hit.tone[1] * lam, hit.tone[2] * lam, 255], 4 * k);
    }
    return { w: sz.w, h: sz.h, depth: depthBuf, rgba };
  }

  // ---- geometry checks -----------------------------------------------------------------------------------------------
  function segmentDistance(p1, q1, p2, q2) {
    const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
    let s, t;
    if (a < 1e-12 && e < 1e-12) return len(r);
    if (a < 1e-12) { s = 0; t = Math.max(0, Math.min(1, f / e)); }
    else {
      const c = dot(d1, r);
      if (e < 1e-12) { t = 0; s = Math.max(0, Math.min(1, -c / a)); }
      else {
        const b = dot(d1, d2), den = a * e - b * b;
        s = den > 1e-12 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0;
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); }
      }
    }
    return len(sub(add(p1, mul(d1, s)), add(p2, mul(d2, t))));
  }
  const MARGIN = 0.03;
  // smallest gap between the moving bone and the fixed bone or bead (negative means they would intersect)
  function clearance(p) {
    const S = scene(p), up = S.bodies[0].parts, low = S.bodies[1].parts, bead = S.bodies[4].parts[0];
    let gap = Infinity;
    for (const L of low) {
      for (const U of [...up, bead]) gap = Math.min(gap, segmentDistance(L.a, L.b, U.a, U.b) - L.r - U.r);
    }
    for (const U of up) gap = Math.min(gap, segmentDistance(U.a, U.b, bead.a, bead.b) - U.r - bead.r);
    return gap;
  }
  const collides = (p) => clearance(p) < MARGIN;

  // Does anything leave the image window? Bones and the bead must sit wholly inside it; the sleeves may run off the
  // top and bottom edges (like a limb running off a film) but never off the sides. Checked at one view, or every 5 degrees.
  const VIEWS = Array.from({ length: 37 }, (_, i) => -90 + 5 * i);
  function clipped(p, thetaDeg) {
    if (thetaDeg == null) return VIEWS.some((t) => clipped(p, t));
    const W = MODEL.window, m = 0.05;
    for (const body of scene(p).bodies) for (const pt of body.parts) {
      const b = screenBox(pt, thetaDeg);
      if (b.x0 < W.xmin + m || b.x1 > W.xmax - m) return true;
      if (body.kind !== "sleeve" && (b.y0 < W.ymin + m || b.y1 > W.ymax - m)) return true;
    }
    return false;
  }

  function withinRanges(p) {
    const P = pose(p);
    return POSE_KEYS.every((k) => typeof P[k] === "number" && isFinite(P[k]) && P[k] >= VARIABLES[k].min - 1e-9 && P[k] <= VARIABLES[k].max + 1e-9);
  }
  const valid = (p) => withinRanges(p) && !collides(p) && !clipped(p);
  const blocks = (p) => collides(p) || clipped(p);

  // Change one thing: move one variable; if the move would make bodies meet, stop at the last clear value.
  function setOne(p, key, value) {
    const from = pose(p), V = VARIABLES[key];
    if (!V || V.kind !== "pose") throw new Error("not a pose variable: " + key);
    const v = Math.max(V.min, Math.min(V.max, value));
    const cand = Object.assign({}, from, { [key]: v });
    if (!blocks(cand)) return { pose: cand, blocked: false, reason: null };
    const reason = collides(cand) ? "contact" : "edge";
    if (blocks(from)) return { pose: from, blocked: true, reason };
    let lo = from[key], hi = v;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (blocks(Object.assign({}, from, { [key]: mid }))) hi = mid; else lo = mid; }
    const snapped = Math.trunc((lo - from[key]) / V.step) * V.step + from[key];
    const safe = !blocks(Object.assign({}, from, { [key]: snapped })) ? snapped : from[key];
    return { pose: Object.assign({}, from, { [key]: +safe.toFixed(6) }), blocked: true, reason };
  }

  // ---- what the image shows -------------------------------------------------------------------------------------------
  // largest difference in pixel value between two renders (0..1), and the count of pixels that differ by more than tol
  function imageDifference(r1, r2, tol) {
    let max = 0, n = 0, t = tol == null ? 1 / 255 : tol;
    for (let k = 0; k < r1.I.length; k++) {
      const d = Math.abs(Math.exp(-K * r1.I[k]) - Math.exp(-K * r2.I[k]));
      if (d > max) max = d;
      if (d > t) n++;
    }
    return { max, pixels: n };
  }
  // Same image? Tested on rendered pixels at the given size: a difference smaller than one grey level is invisible.
  function sameImage(pA, pB, thetaDeg, size) {
    const d = imageDifference(renderProjection(pA, thetaDeg, size || { w: 110, h: 182 }), renderProjection(pB, thetaDeg, size || { w: 110, h: 182 }));
    return d.pixels === 0;
  }
  // projected horizontal offset between the same landmark in two poses at one view
  function landmarkShift(pA, pB, name, thetaDeg) {
    const a = project(landmarks(pA)[name], thetaDeg), b = project(landmarks(pB)[name], thetaDeg);
    return { dx: b.x - a.x, dy: b.y - a.y };
  }
  // the view among candidates where two poses differ most (largest landmark separation on screen)
  function mostTelling(pA, pB, views) {
    let best = null;
    for (const v of views) {
      let m = 0;
      for (const name of Object.keys(MODEL.landmarks.lower)) { const s = landmarkShift(pA, pB, name, v); m = Math.max(m, Math.hypot(s.dx, s.dy)); }
      if (!best || m > best.shift + 1e-9) best = { view: v, shift: m };
    }
    return best;
  }

  // ---- measurement (model coordinates of the projection plane, so a resize never changes a reading) ----------------
  function measureLine(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    const fromVertical = length ? Math.atan2(Math.abs(dx), Math.abs(dy)) / DEG : 0;
    return { length, dx, dy, fromVertical };
  }
  function angleBetween(l1, l2) {
    const v1 = [l1[1].x - l1[0].x, l1[1].y - l1[0].y], v2 = [l2[1].x - l2[0].x, l2[1].y - l2[0].y];
    const n1 = Math.hypot(...v1), n2 = Math.hypot(...v2);
    if (!n1 || !n2) return 0;
    const c = Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2)));
    const a = Math.acos(c) / DEG;
    return Math.min(a, 180 - a); // angle between lines, 0 to 90
  }
  // a true 3D distance between two named landmarks, for comparison with what a projection shows
  function trueDistance(p, n1, n2) { const L = landmarks(p); return len(sub(L[n1], L[n2])); }

  return {
    VERSION, MODEL, VARIABLES, POSE_KEYS, REST, DEG, pose, lowerMatrix, apply, scene, landmarks, camera, project,
    capsuleInterval, unionLength, grid, DEFAULT_SIZE, renderProjection, renderSurface, segmentDistance, clearance, collides,
    clipped, VIEWS, blocks, withinRanges, valid, setOne, imageDifference, sameImage, landmarkShift, mostTelling, measureLine, angleBetween, trueDistance, DARK,
  };
});
