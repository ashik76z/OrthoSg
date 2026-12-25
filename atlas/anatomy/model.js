// Reads the packed 3D models (written by tools/atlas3d) into three.js geometry. Used by the 3D anatomy page and the elbow page.
// Data axes: +x patient's left, -y front, +z up, millimetres. Scene axes: +X patient's left, +Y up, +Z front.
import { BufferGeometry, BufferAttribute } from 'three';

export function supported() {
  if (typeof DecompressionStream === 'undefined') return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
const unzig = (z) => (z >>> 1) ^ -(z & 1);
export async function unpack(url, parts) {
  const res = await fetch(url); if (!res.ok) throw new Error(url);
  const buf = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return parts.map((p) => {
    const nv = p.v * 3, pos = new Float32Array(nv), idx = new Uint32Array(p.i);
    const axis = [0, 1, 2].map((a) => {
      const out = new Float32Array(p.v); let q = 0;
      for (let k = 0; k < p.v; k++) { const j = p.o + a * p.v + k; q += unzig(buf[j] | (buf[j + nv] << 8)); out[k] = p.lo[a] + q * p.s; }
      return out;
    });
    for (let k = 0; k < p.v; k++) { pos[k * 3] = axis[0][k]; pos[k * 3 + 1] = axis[2][k]; pos[k * 3 + 2] = -axis[1][k]; }
    const io = p.o + nv * 2; let top = 0;
    for (let k = 0; k < p.i; k++) { const i = top - (buf[io + k] | (buf[io + p.i + k] << 8)); if (i === top) top++; idx[k] = i; }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(new BufferAttribute(idx, 1)); g.computeVertexNormals();
    hollow(g); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  });
}
// Darkens hollows and lightens ridges a little, measured from the mesh itself, so foramina and grooves read clearly.
function hollow(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, n = P.length / 3;
  const s = new Float32Array(n), c = new Uint16Array(n), col = new Float32Array(n * 3);
  const edge = (a, b) => {
    a *= 3; b *= 3; const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2];
    s[a / 3] += (x * N[a] + y * N[a + 1] + z * N[a + 2]) / (Math.hypot(x, y, z) || 1); c[a / 3]++;
  };
  for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) { const a = I[k + e], b = I[k + (e + 1) % 3]; edge(a, b); edge(b, a); }
  for (let i = 0; i < n; i++) {
    const t = Math.max(0.5, Math.min(1.08, 0.97 - 0.95 * (c[i] ? s[i] / c[i] : 0))), warm = t < 0.95;
    col[i * 3] = t; col[i * 3 + 1] = warm ? t * 0.97 : t; col[i * 3 + 2] = warm ? t * 0.93 : t;
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
}
