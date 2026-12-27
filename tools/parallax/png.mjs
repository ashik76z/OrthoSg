// Minimal PNG writer for evidence images (zlib from Node, no dependencies).
import { deflateSync } from "node:zlib";
const T = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const t = Buffer.from(type), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
export function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// place images side by side with a gap
export function strip(images, gap = 8, bg = [248, 247, 243, 255]) {
  const w = images.reduce((s, i) => s + i.w, 0) + gap * (images.length - 1), h = Math.max(...images.map((i) => i.h));
  const out = new Uint8ClampedArray(w * h * 4); for (let k = 0; k < w * h; k++) out.set(bg, 4 * k);
  let x0 = 0; for (const im of images) { for (let y = 0; y < im.h; y++) out.set(im.rgba.subarray(y * im.w * 4, (y + 1) * im.w * 4), (y * w + x0) * 4); x0 += im.w + gap; }
  return { w, h, rgba: out };
}
