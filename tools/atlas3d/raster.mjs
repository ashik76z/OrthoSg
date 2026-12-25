// A small orthographic renderer for the drill figures: solid bone, and a simulated radiograph of the same shape.
// Input mesh is already in view axes: u right, v down, d towards the viewer, all in stage units. Output is RGBA.
import { deflateSync, crc32 } from "node:zlib";
export function normals({ pos, idx }) {
  const N = new Float64Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += n[k];
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
const blur = (src, w, h, r) => { // box blur, twice each way
  let a = src; for (let pass = 0; pass < 2; pass++) for (const [n, m, sn, sm] of [[h, w, w, 1], [w, h, 1, w]]) {
    const b = new Float32Array(a.length);
    for (let i = 0; i < n; i++) { let s = 0; const o = i * sn; for (let j = -r; j <= r; j++) s += a[o + Math.max(0, Math.min(m - 1, j)) * sm]; for (let j = 0; j < m; j++) { b[o + j * sm] = s / (2 * r + 1); s += a[o + Math.min(m - 1, j + r + 1) * sm] - a[o + Math.max(0, j - r) * sm]; } }
    a = b;
  } return a;
};
/** box = [u0, v0, u1, v1] in stage units; k = pixels per stage unit; mm = stage units per millimetre; flip: mesh mirrored, so faces are inside out;
 *  near: keep only what lies in front of this depth, in millimetres (solid look); mask: outline only */
export function render(mesh, box, k, mm, { flip = false, colour = [236, 224, 199], shell = 1.6, near = -1e9, mask = false } = {}) {
  const SS = mask ? 1 : 2; // samples per pixel, each way
  const W = Math.ceil((box[2] - box[0]) * k), H = Math.ceil((box[3] - box[1]) * k), w = W * SS, h = H * SS, q = k * SS, { pos, idx } = mesh, N = normals(mesh), sg = flip ? 1 : -1; // view axes are left-handed
  const Z = new Float32Array(w * h).fill(-1e9), NX = new Float32Array(w * h), NY = new Float32Array(w * h), NZ = new Float32Array(w * h), chord = new Float32Array(w * h), cort = new Float32Array(w * h);
  for (let t = 0; t < idx.length; t += 3) {
    const I = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], X = I.map((i) => (pos[i] - box[0]) * q), Y = I.map((i) => (pos[i + 1] - box[1]) * q);
    const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(area) < 1e-9) continue;
    const front = area * sg > 0;
    for (let y = Math.max(0, Math.ceil(Math.min(...Y) - 0.5)); y <= Math.min(h - 1, Math.floor(Math.max(...Y) - 0.5)); y++) for (let x = Math.max(0, Math.ceil(Math.min(...X) - 0.5)); x <= Math.min(w - 1, Math.floor(Math.max(...X) - 0.5)); x++) {
      const px = x + 0.5 + 1e-5, py = y + 0.5 + 2e-5, b1 = ((px - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (py - Y[0])) / area, b2 = ((X[1] - X[0]) * (py - Y[0]) - (px - X[0]) * (Y[1] - Y[0])) / area, b0 = 1 - b1 - b2;
      if (b0 < -1e-6 || b1 < -1e-6 || b2 < -1e-6) continue;
      const o = y * w + x, at = (A, e) => A[I[0] + e] * b0 + A[I[1] + e] * b1 + A[I[2] + e] * b2, d = at(pos, 2) / mm, nz = at(N, 2) * sg;
      chord[o] += front ? d : -d; cort[o] += Math.min(9, shell / Math.max(0.12, Math.abs(nz)));
      if (front && d > Z[o]) { Z[o] = d; NX[o] = at(N, 0) * sg; NY[o] = at(N, 1) * sg; NZ[o] = nz; }
    }
  }
  for (let y = 0; y < h; y++) for (let x = 2; x < w - 2; x++) { // hairline slits along a shared triangle edge take their neighbour's value
    const o = y * w + x; if (Z[o] > -1e8) continue; const l = Z[o - 1] > -1e8 ? o - 1 : 0, e = Z[o + 1] > -1e8 ? o + 1 : Z[o + 2] > -1e8 ? o + 2 : 0;
    if (l && e && Math.abs(Z[l] - Z[e]) < 4) for (const A of [Z, NX, NY, NZ, chord, cort]) A[o] = A[l];
  }
  if (mask) return { W, H, mask: Z.map((z) => (z > -1e8 ? 1 : 0)) };
  // soft occlusion: how far a point sits behind its surroundings
  const inside = Float32Array.from(Z, (z) => (z > -1e8 ? 1 : 0)), occ = new Float32Array(w * h);
  for (const [mmr, g] of [[2.5, 0.16], [7, 0.075]]) { const r = Math.max(1, Math.round(mmr * mm * q / 2)), a = blur(Z.map((z) => (z > -1e8 ? z : 0)), w, h, r), b = blur(inside, w, h, r); for (let i = 0; i < occ.length; i++) if (inside[i]) occ[i] += g * Math.max(0, Math.min(5, a[i] / b[i] - Z[i])); }
  { // the source meshes are coarse: soften the shading, not the outline
    const br = Math.max(1, Math.round(1.1 * mm * q)), m = blur(inside, w, h, br); for (const A of [NX, NY, NZ]) { const b = blur(A, w, h, br); for (let i = 0; i < b.length; i++) if (inside[i]) A[i] = 0.25 * A[i] + 0.75 * b[i] / m[i]; }
  }
  const solid = Buffer.alloc(W * H * 4), film = Buffer.alloc(W * H * 4), L = [-0.45, -0.55, 0.7], ll = Math.hypot(...L);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = [0, 0, 0], a = 0, T = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const o = (y * SS + j) * w + x * SS + i, len = Math.max(0, chord[o]);
      T += Math.exp(-(0.013 * len + 0.062 * Math.min(cort[o], len)));
      if (!inside[o] || Z[o] < near) continue; a++;
      const n = Math.hypot(NX[o], NY[o], NZ[o]) || 1, key = Math.max(0, (NX[o] * L[0] + NY[o] * L[1] + NZ[o] * L[2]) / n / ll), rim = Math.max(0, NX[o] / n) * 0.12;
      const lum = (0.27 + 0.1 * -NY[o] / n + 0.66 * key + rim) * 1.1 * Math.exp(-occ[o]), warm = 1 - 0.1 * (1 - Math.min(1, lum));
      c[0] += Math.min(255, colour[0] * lum); c[1] += Math.min(255, colour[1] * lum * (0.5 + warm / 2)); c[2] += Math.min(255, colour[2] * lum * warm);
    }
    const o = (y * W + x) * 4; if (a) for (let e = 0; e < 3; e++) solid[o + e] = Math.round(c[e] / a); solid[o + 3] = Math.round((255 * a) / SS / SS);
    film[o] = 226; film[o + 1] = 232; film[o + 2] = 236; film[o + 3] = Math.round(255 * (1 - T / SS / SS));
  }
  return { W, H, solid, film };
}
export function png(rgba, W, H) {
  const raw = Buffer.alloc((W * 4 + 1) * H); for (let y = 0; y < H; y++) rgba.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
