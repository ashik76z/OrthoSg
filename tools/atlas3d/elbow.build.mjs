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
import { pack, parseObj } from "./pack.mjs";
import { field, smax, surface, useSimplifier } from "./sdf.mjs";

const [DATA, PKG] = process.argv.slice(2);
if (!DATA || !PKG) { console.error("usage: elbow.build.mjs <data dir> <three package dir>"); process.exit(1); }
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "atlas", "elbow-ossification", "model");
const { MeshoptSimplifier } = await import(pathToFileURL(resolve(PKG, "examples/jsm/libs/meshopt_simplifier.module.js")));
await MeshoptSimplifier.ready; useSimplifier(MeshoptSimplifier);

// data axes, right arm: -x lateral, +x medial, -y front, +z up, millimetres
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

mkdirSync(OUT, { recursive: true });
const parts = [], chunks = []; let off = 0;
const add = (key, m) => { const { bytes, lo, step } = pack(m); parts.push({ n: key, v: m.pos.length / 3, i: m.idx.length, o: off, lo: lo.map((x) => +x.toFixed(3)), s: +step.toPrecision(7) }); chunks.push(bytes); off += bytes.length; };
for (const name of Object.keys(FILE)) {
  const F = field(parseObj(readFileSync(join(DATA, "obj", `${FILE[name]}.obj`), "utf8")), BOX[name]), ph = PHYSIS[name];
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
