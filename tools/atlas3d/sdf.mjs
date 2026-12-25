// Cutting a closed bone mesh into closed pieces: signed distance on a grid, divided, turned back into a surface.
// Shared by elbow.build.mjs and lab.build.mjs. Pass the simplifier once with useSimplifier().
import { reorder } from "./pack.mjs";
let MeshoptSimplifier = null;
export const useSimplifier = (m) => { MeshoptSimplifier = m; };
export const smax = (a, b, k = 2) => { const t = Math.max(0, Math.min(1, 0.5 + (a - b) / (2 * k))); return b + (a - b) * t + k * t * (1 - t); };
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
export function field({ pos, idx }, [lo, hi], H = 0.8) {
  const BAND = 3 * H, n = lo.map((l, i) => Math.ceil((hi[i] - l) / H) + 1), S = new Float32Array(n[0] * n[1] * n[2]).fill(BAND);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k), P = (i, j, k) => [lo[0] + i * H, lo[1] + j * H, lo[2] + k * H];
  const votes = new Uint8Array(S.length);
  for (let t = 0; t < idx.length; t += 3) {
    const T = [0, 1, 2].map((e) => pos.slice(idx[t + e] * 3, idx[t + e] * 3 + 3));
    const a = [0, 1, 2].map((d) => Math.max(0, Math.ceil((Math.min(T[0][d], T[1][d], T[2][d]) - BAND - lo[d]) / H))), b = [0, 1, 2].map((d) => Math.min(n[d] - 1, Math.floor((Math.max(T[0][d], T[1][d], T[2][d]) + BAND - lo[d]) / H)));
    const e1 = sub(T[1], T[0]), e2 = sub(T[2], T[0]), N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...N) || 1; N.forEach((x, i) => { N[i] = x / nl; }); N.push(dot(N, T[0])); // points far from its plane are skipped
    for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) { if (Math.abs((lo[0] + i * H) * N[0] + (lo[1] + j * H) * N[1] + (lo[2] + k * H) * N[2] - N[3]) > BAND) continue; const q = at(i, j, k), d = triDist(P(i, j, k), ...T); if (d < S[q]) S[q] = d; }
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
  return { S, n, P, at, H, BAND };
}
// closed surface where f < 0 (surface nets), f given the grid value of the bone and the position
export function surface({ S, n, P, at, H, BAND }, f, cap = Infinity) {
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
