// Mesh packing shared by the 3D builders. Read back by lab/draw-the-line/model.js.
// 14-bit positions and indices, zigzag deltas, low bytes then high bytes; the caller gzips the result.
const zz = (d) => (d << 1) ^ (d >> 31);
const planes = (a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, i) => { if (v < 0 || v > 65535) throw new Error("delta overflow"); b[i] = v & 255; b[a.length + i] = v >> 8; }); return b; };
// vertices in the order the triangles use them, so the numbers compress well; unused vertices are dropped
export const reorder = (pos, idx) => { const order = new Map(), p2 = [], i2 = idx.map((i) => { if (!order.has(i)) { order.set(i, order.size); p2.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } return order.get(i); }); return { pos: p2, idx: i2 }; };
export const pack = ({ pos, idx }) => {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const size = Math.max(...hi.map((h, i) => h - lo[i])), step = size / 16383, last = [0, 0, 0], pd = [[], [], []];
  pos.forEach((v, i) => { const a = i % 3, q = Math.round((v - lo[a]) / step); pd[a].push(zz(q - last[a])); last[a] = q; });
  let top = 0; const id = idx.map((i) => { const d = top - i; if (i === top) top++; return d; });
  return { bytes: Buffer.concat([planes(pd.flat()), planes(id)]), lo, hi, step };
};
// one BodyParts3D OBJ file as a welded triangle mesh
export const parseObj = (text) => {
  const pos = [], idx = [], map = new Map(), vs = [];
  for (const l of text.split("\n")) {
    if (l.startsWith("v ")) { const p = l.trim().split(/\s+/).slice(1, 4).map(Number); const k = p.map((x) => x.toFixed(3)).join(); if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(...p); } vs.push(map.get(k)); }
    else if (l.startsWith("f ")) { const f = l.trim().split(/\s+/).slice(1).map((t) => vs[parseInt(t) - 1]); for (let i = 2; i < f.length; i++) if (f[0] !== f[i - 1] && f[i] !== f[i - 1] && f[0] !== f[i]) idx.push(f[0], f[i - 1], f[i]); }
  }
  return { pos, idx };
};
