'use strict';
// OrthoSG SCFE pinning simulator: works out a simulated image-intensifier view of real bone shapes for any slip and beam angle.
// Rendering only: nothing here is scored. The scoring geometry stays in pinning.js, and the bones are placed to match it:
// the head is centred on the scoring sphere (same radius) and the growth plate is the scoring plane.
// Shapes: bones.bin, cut from an adult femur and hip bone (BodyParts3D 4.0, CC BY 4.0) by tools/atlas3d/lab.build.mjs.
(function (root) {
  const HINGE = 22; // mm: the epiphysis rides round a centre this far down the neck from the growth plate, so it slides and tilts together
  const rad = (d) => (d * Math.PI) / 180;
  /** unpack one shape: flat arrays of positions (mm) and triangle corners */
  function decode(buf, p) {
    const pos = new Float32Array(p.v * 3), idx = new Uint32Array(p.i), nv = p.v * 3;
    for (let a = 0; a < 3; a++) { let q = 0; for (let k = 0; k < p.v; k++) { const j = p.o + a * p.v + k, z = buf[j] | (buf[j + nv] << 8); q += (z >>> 1) ^ -(z & 1); pos[k * 3 + a] = p.lo[a] + q * p.s; } }
    let top = 0; const io = p.o + nv * 2;
    for (let k = 0; k < p.i; k++) { const i = top - (buf[io + k] | (buf[io + p.i + k] << 8)); if (i === top) top++; idx[k] = i; }
    return { pos, idx, nor: normals(pos, idx) };
  }
  function normals(P, I) {
    const N = new Float32Array(P.length);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return N;
  }
  /** where the pieces go for a slip: the head turns back by the slip about its own centre; the femur moves forward as one piece without turning */
  function place(neckAxis, slip) {
    const a = neckAxis(slip), b = neckAxis(0);
    return { turn: slip, shift: [HINGE * (a.x - b.x), HINGE * (a.y - b.y), HINGE * (a.z - b.z)] };
  }
  /** add one shape to the running path length and cortex length of every pixel. beam: degrees from AP towards lateral */
  function expose(acc, shape, { turn = 0, shift = [0, 0, 0], beam, box, k, weight = 1 }) {
    const { W, H, len, cor } = acc, { pos, idx, nor } = shape, n = pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), D = new Float32Array(n), F = new Float32Array(n);
    const ct = Math.cos(rad(turn)), st = Math.sin(rad(turn)), cb = Math.cos(rad(beam)), sb = Math.sin(rad(beam));
    for (let i = 0; i < n; i++) {
      const o = i * 3, x = pos[o] * ct - pos[o + 2] * st + shift[0], y = pos[o + 1] + shift[1], z = pos[o] * st + pos[o + 2] * ct + shift[2];
      X[i] = (x - box[0]) * k; Y[i] = (-(y * cb - z * sb) - box[1]) * k; D[i] = y * sb + z * cb;
      F[i] = Math.max(0.12, Math.abs(nor[o + 1] * sb + (nor[o] * st + nor[o + 2] * ct) * cb));
    }
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2], x0 = X[a], y0 = Y[a], dx1 = X[b] - x0, dy1 = Y[b] - y0, dx2 = X[c] - x0, dy2 = Y[c] - y0, area = dx1 * dy2 - dx2 * dy1;
      if (Math.abs(area) < 1e-9) continue;
      const sign = area > 0 ? weight : -weight, d0 = D[a], d1 = D[b] - d0, d2 = D[c] - d0, f0 = F[a], f1 = F[b] - f0, f2 = F[c] - f0;
      const ya = Math.max(0, Math.ceil(Math.min(y0, Y[b], Y[c]) - 0.5)), yb = Math.min(H - 1, Math.floor(Math.max(y0, Y[b], Y[c]) - 0.5)), xa = Math.max(0, Math.ceil(Math.min(x0, X[b], X[c]) - 0.5)), xb = Math.min(W - 1, Math.floor(Math.max(x0, X[b], X[c]) - 0.5));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const px = x + 0.50001 - x0, py = y + 0.50002 - y0, w1 = (px * dy2 - dx2 * py) / area, w2 = (dx1 * py - px * dy1) / area;
        if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
        const o = y * W + x; len[o] -= sign * (d0 + w1 * d1 + w2 * d2); cor[o] += weight * Math.min(9, 1.5 / (f0 + w1 * f1 + w2 * f2));
      }
    }
  }
  /** opacity of every pixel, 0 to 1, for one view */
  function view(shapes, { neckAxis, slip, beam, box = [-48, -56, 68, 56], k = 4, socket = false }) {
    const W = Math.round((box[2] - box[0]) * k), H = Math.round((box[3] - box[1]) * k), acc = { W, H, len: new Float32Array(W * H), cor: new Float32Array(W * H) }, p = place(neckAxis, slip);
    expose(acc, shapes.epi, { turn: p.turn, beam, box, k }); expose(acc, shapes.femur, { shift: p.shift, beam, box, k });
    if (socket) expose(acc, shapes.socket, { beam, box, k, weight: 0.45 });
    const out = new Float32Array(W * H);
    for (let i = 0; i < out.length; i++) { const l = Math.max(0, acc.len[i]); out[i] = 1 - Math.exp(-(0.011 * l + 0.06 * Math.min(acc.cor[i], l))); }
    return { W, H, alpha: out };
  }
  /** fetch and unpack the bones; rejects when the browser cannot, and the page then keeps its line drawing */
  async function load(base = '/lab/scfe-pinning/') {
    const [m, b] = await Promise.all([fetch(base + 'bones.json'), fetch(base + 'bones.bin')]); if (!m.ok || !b.ok) throw new Error('bones');
    const { parts } = await m.json(), buf = new Uint8Array(await new Response(b.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return Object.fromEntries(parts.map((p) => [p.n, decode(buf, p)]));
  }
  const api = { HINGE, decode, place, view, load };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_PINFILM = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
