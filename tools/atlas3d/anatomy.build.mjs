// Builds the 3D anatomy models for /atlas/anatomy from BodyParts3D 4.0 (CC BY 4.0).
//   node tools/atlas3d/anatomy.build.mjs <data dir> <three package dir>
// <data dir> holds isa_element_parts.txt and obj/ (isa_BP3D_4.0_obj_99.zip unpacked). See README.md.
// Writes atlas/anatomy/models/<region>-<layer>.bin (gzip) and manifest.json.
// Every name comes from the BodyParts3D table; RENAME holds the only wording changes. No shape is drawn or moved by hand:
// meshes are welded, simplified above a triangle limit and stored to within the precision printed at the end.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [DATA, PKG] = process.argv.slice(2);
if (!DATA || !PKG) { console.error("usage: anatomy.build.mjs <data dir> <three package dir>"); process.exit(1); }
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "atlas", "anatomy", "models");
const { MeshoptSimplifier } = await import(pathToFileURL(resolve(PKG, "examples/jsm/libs/meshopt_simplifier.module.js")));
await MeshoptSimplifier.ready;

const R = (s) => s.split("|").map((n) => `right ${n}`);
const list = (s) => s.split("|");
const ORD = list("first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth");
const FINGERS = list("thumb|index finger|middle finger|ring finger|little finger"), TOES = list("big toe|second toe|third toe|fourth toe|little toe");
const digits = (side, d) => d.flatMap((x, i) => (i ? ["proximal", "middle", "distal"] : ["proximal", "distal"]).map((p) => `${p} phalanx of ${side} ${x}`));
const nth = (side, bone) => ORD.slice(0, 5).map((o) => `${side} ${o} ${bone}`);
const both = (f) => [...f("right"), ...f("left")];

const vertebrae = ["atlas", "axis", ...ORD.slice(2, 7).map((o) => `${o} cervical vertebra`), ...ORD.map((o) => `${o} thoracic vertebra`), ...ORD.slice(0, 5).map((o) => `${o} lumbar vertebra`)];
// BodyParts3D has no separate disc below T12, so T12/L1 is absent from the model
const discs = vertebrae.slice(1).filter((v) => v !== "twelfth thoracic vertebra").map((v) => `intervertebral disk of ${v}`);
const carpals = (s) => list("scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate").map((n) => `${s} ${n}`);
const tarsals = (s) => [...list("talus|calcaneus|cuboid bone|medial cuneiform bone|intermediate cuneiform bone|lateral cuneiform bone").map((n) => `${s} ${n}`), `navicular bone of ${s} foot`];
const hand = (s) => [...carpals(s), ...nth(s, "metacarpal bone"), ...digits(s, FINGERS)];
const foot = (s) => [...tarsals(s), ...nth(s, "metatarsal bone"), ...digits(s, TOES)];
const limbs = (s) => [...list("clavicle|scapula|humerus|radius|ulna|hip bone|femur|patella|tibia|fibula").map((n) => `${s} ${n}`), ...hand(s), ...foot(s)];
const skull = ["frontal bone", "occipital bone", "sphenoid bone", "mandible", ...both((s) => list("parietal bone|temporal bone|zygomatic bone|maxilla|nasal bone").map((n) => `${s} ${n}`))];
const costal = (s) => ORD.slice(0, 7).map((o) => `${s} ${o} costal cartilage`);

// region > layer > names. "focus" is what the camera frames; long bones and muscles are shown whole.
const REGIONS = {
  whole: { cap: 900, focus: null, bone: [...skull, ...vertebrae, "sacrum", "manubrium", "body of sternum", ...both((s) => [...ORD.map((o) => `${s} ${o} rib`), ...limbs(s)])], soft: both(costal) },
  spine: { cap: 5000, focus: [...vertebrae, "sacrum"], bone: [...vertebrae, "sacrum"], soft: discs,
    muscle: R("iliocostalis lumborum|iliocostalis thoracis|iliocostalis cervicis|longissimus thoracis|longissimus cervicis|longissimus capitis|spinalis thoracis|semispinalis thoracis|semispinalis cervicis|semispinalis capitis|splenius capitis|splenius cervicis|psoas major|scalenus anterior|scalenus medius|scalenus posterior|sternocleidomastoid"),
    artery: ["abdominal aorta", "descending thoracic aorta", "right vertebral artery"] },
  shoulder: { cap: 6000, focus: R("scapula|clavicle"), bone: [...R("scapula|clavicle|humerus"), "manubrium"],
    muscle: [...R("supraspinatus|infraspinatus muscle|teres minor|subscapularis|teres major|coracobrachialis|pectoralis minor|levator scapulae|rhomboid major|rhomboid minor"), "clavicular part of right deltoid", "acromial part of right deltoid", "spinal part of right deltoid", "long head of right biceps brachii", "short head of right biceps brachii", "long head of right triceps brachii"],
    artery: R("subclavian artery|axillary artery|brachial artery|anterior circumflex humeral artery|posterior circumflex humeral artery|circumflex scapular artery|subscapular artery|suprascapular artery") },
  elbow: { cap: 5000, focus: "elbow", bone: R("humerus|radius|ulna"), soft: ["interosseous membrane of right forearm"],
    muscle: [...R("brachialis|brachioradialis|anconeus|supinator|extensor carpi radialis longus|extensor carpi radialis brevis|extensor digitorum|extensor carpi ulnaris|flexor carpi radialis|palmaris longus|flexor digitorum superficialis"), "long head of right biceps brachii", "short head of right biceps brachii", "long head of right triceps brachii", "lateral head of right triceps brachii", "medial head of right triceps brachii", "humeral head of right pronator teres", "ulnar head of right pronator teres", "humeral head of right flexor carpi ulnaris", "ulnar head of right flexor carpi ulnaris"],
    artery: R("brachial artery|deep brachial artery|radial artery|ulnar artery|radial recurrent artery|anterior ulnar recurrent artery|posterior ulnar recurrent artery|superior ulnar collateral artery|inferior ulnar collateral artery|common interosseous artery") },
  hand: { cap: 5000, focus: hand("right"), bone: [...R("radius|ulna"), ...hand("right")], soft: ["flexor retinaculum of right wrist"],
    muscle: [...R("abductor pollicis brevis|opponens pollicis|flexor pollicis brevis|flexor pollicis longus|abductor pollicis longus|extensor pollicis longus|extensor pollicis brevis|extensor indicis|extensor digiti minimi|extensor digitorum|flexor digitorum profundus|flexor digitorum superficialis|pronator quadratus"), "oblique head of right adductor pollicis", "transverse head of right adductor pollicis", "abductor digiti minimi of right hand", "flexor digiti minimi brevis of right hand", "opponens digiti minimi of right hand", "set of dorsal interossei of right hand", "set of palmar interossei of right hand", "set of lumbricals of right hand"],
    artery: R("radial artery|ulnar artery|anterior interosseous artery|palmar metacarpal artery|first common palmar digital artery|second common palmar digital artery|third common palmar digital artery|fourth common palmar digital artery") },
  hip: { cap: 6000, focus: "hip", bone: [...R("hip bone|femur"), "left hip bone", "sacrum", "fifth lumbar vertebra"],
    muscle: [...R("gluteus maximus|gluteus medius|gluteus minimus|tensor fasciae latae|piriformis|obturator internus|obturator externus|gemellus superior|gemellus inferior|quadratus femoris|psoas major|iliacus|pectineus|adductor longus|adductor brevis|adductor magnus|adductor minimus|rectus femoris|sartorius|gracilis")],
    artery: R("common iliac artery|external iliac artery|internal iliac artery|femoral artery|lateral circumflex femoral artery") },
  knee: { cap: 6000, focus: "knee", bone: R("femur|patella|tibia|fibula"), soft: ["interosseous membrane of right leg"],
    muscle: [...R("rectus femoris|vastus lateralis|vastus medialis|vastus intermedius|semimembranosus|semitendinosus|sartorius|gracilis|popliteus|plantaris"), "long head of right biceps femoris", "short head of right biceps femoris", "medial head of right gastrocnemius", "lateral head of right gastrocnemius"],
    artery: R("femoral artery|popliteal artery|lateral superior genicular artery|medial superior genicular artery|inferior lateral genicular artery|inferior medial genicular artery|middle genicular artery|anterior tibial artery|posterior tibial artery") },
  foot: { cap: 5000, focus: foot("right"), bone: [...R("tibia|fibula"), ...foot("right"), "sesamoid bone of right foot"], soft: R("calcaneal tendon|long plantar ligament"),
    muscle: [...R("tibialis anterior|tibialis posterior|fibularis longus|fibularis brevis|fibularis tertius|extensor digitorum longus|extensor hallucis longus|extensor hallucis brevis|flexor digitorum longus|flexor hallucis longus|flexor digitorum brevis|flexor accessorius|abductor hallucis|soleus"), "abductor digiti minimi of right foot", "oblique head of right adductor hallucis", "transverse head of right adductor hallucis", "medial head of right flexor hallucis brevis", "lateral head of right flexor hallucis brevis"],
    artery: R("anterior tibial artery|posterior tibial artery|dorsalis pedis artery|arcuate artery|lateral plantar artery|medial plantar artery|deep plantar artery|lateral tarsal artery") },
};
// wording only: British spelling and the names used in the clinic
const RENAME = { triquetral: "triquetrum", "cuboid bone": "cuboid", "hip bone": "hip bone (ilium, ischium and pubis)", "infraspinatus muscle": "infraspinatus", atlas: "atlas (C1)", axis: "axis (C2)", "calcaneal tendon": "calcaneal (Achilles) tendon",
  "flexor accessorius": "flexor accessorius (quadratus plantae)", "fibularis longus": "fibularis (peroneus) longus", "fibularis brevis": "fibularis (peroneus) brevis", "fibularis tertius": "fibularis (peroneus) tertius" };
const label = (name, region) => {
  let n = region === "whole" ? name : name.replace(/\bright /, "");
  const v = n.match(/^(\w+) (cervical|thoracic|lumbar) vertebra$/);
  if (v) n = `${n} (${v[2][0].toUpperCase()}${ORD.indexOf(v[1]) + 1})`;
  const d = n.match(/^intervertebral disk of (.+)$/);
  if (d) { const i = vertebrae.indexOf(d[1]), code = (k) => (k < 7 ? `C${k + 1}` : k < 19 ? `T${k - 6}` : k < 24 ? `L${k - 18}` : "S1"); n = `intervertebral disc ${code(i)}/${code(i + 1)}`; }
  if (RENAME[n]) n = RENAME[n]; else if (region === "whole") { const s = n.match(/^(right|left) (.+)$/); if (s && RENAME[s[2]]) n = `${s[1]} ${RENAME[s[2]]}`; }
  n = n.replace(/^set of /, "").replace(/ bone of foot$/, "").replace(/ of (hand|foot)$/, "");
  return n[0].toUpperCase() + n.slice(1);
};

// ---------- meshes ----------
const table = new Map();
for (const l of readFileSync(join(DATA, "isa_element_parts.txt"), "utf8").trim().split(/\r?\n/).slice(1)) {
  const [id, n, f] = l.split("\t"); if (!table.has(n)) table.set(n, { id, files: [] }); table.get(n).files.push(f);
}
const missing = [];
const raw = (file) => {
  const pos = [], idx = [], map = new Map(), vs = [];
  for (const l of readFileSync(join(DATA, "obj", `${file}.obj`), "utf8").split("\n")) {
    if (l.startsWith("v ")) { const p = l.trim().split(/\s+/).slice(1, 4).map(Number); const k = p.map((x) => x.toFixed(3)).join(); if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(...p); } vs.push(map.get(k)); }
    else if (l.startsWith("f ")) { const f = l.trim().split(/\s+/).slice(1).map((t) => vs[parseInt(t) - 1]); for (let i = 2; i < f.length; i++) if (f[0] !== f[i - 1] && f[i] !== f[i - 1] && f[0] !== f[i]) idx.push(f[0], f[i - 1], f[i]); }
  }
  return { pos, idx };
};
const simplify = ({ pos, idx }, cap) => {
  if (idx.length / 3 <= cap) return { pos, idx };
  const [out] = MeshoptSimplifier.simplify(new Uint32Array(idx), new Float32Array(pos), 3, cap * 3, 1);
  return { pos, idx: [...out] }; // unused vertices are dropped when the mesh is reordered below
};
const cache = new Map();
const mesh = (name, cap) => {
  const k = `${name}@${cap}`; if (cache.has(k)) return cache.get(k);
  const t = table.get(name); if (!t) { missing.push(name); return null; }
  const pos = [], idx = [];
  for (const f of t.files) { const m = simplify(raw(f), cap), o = pos.length / 3; for (const p of m.pos) pos.push(p); for (const i of m.idx) idx.push(i + o); }
  // vertices in the order the triangles use them, so the numbers compress well
  const order = new Map(), p2 = [], i2 = idx.map((i) => { if (!order.has(i)) { order.set(i, order.size); p2.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } return order.get(i); });
  const m = { id: t.id, pos: p2, idx: i2 }; cache.set(k, m); return m;
};

// ---------- pack: 14-bit positions and indices, zigzag deltas, low bytes then high bytes, gzip ----------
const zz = (d) => (d << 1) ^ (d >> 31);
const planes = (a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, i) => { if (v < 0 || v > 65535) throw new Error("delta overflow"); b[i] = v & 255; b[a.length + i] = v >> 8; }); return b; };
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const manifest = { source: "BodyParts3D 4.0, © The Database Center for Life Science licensed under CC Attribution 4.0 International", regions: {} };
let total = 0, worst = 0;
for (const [region, def] of Object.entries(REGIONS)) {
  const boxes = {}, layers = {};
  for (const layer of ["bone", "soft", "muscle", "artery"]) {
    if (!def[layer]) continue;
    const chunks = [], parts = []; let off = 0;
    for (const name of def[layer]) {
      const m = mesh(name, def.cap); if (!m) continue;
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      m.pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
      const size = Math.max(...hi.map((h, i) => h - lo[i])), step = size / 16383; worst = Math.max(worst, step / 2);
      const last = [0, 0, 0], pd = [[], [], []];
      m.pos.forEach((v, i) => { const a = i % 3, q = Math.round((v - lo[a]) / step); pd[a].push(zz(q - last[a])); last[a] = q; });
      let top = 0; const id = m.idx.map((i) => { const d = top - i; if (i === top) top++; return d; });
      const b = Buffer.concat([planes(pd.flat()), planes(id)]);
      chunks.push(b); boxes[name] = { lo, hi };
      parts.push({ n: label(name, region), f: m.id, v: m.pos.length / 3, i: m.idx.length, o: off, lo: lo.map((x) => +x.toFixed(3)), s: +step.toPrecision(7) });
      off += b.length;
    }
    const gz = gzipSync(Buffer.concat(chunks), { level: 9 }); total += gz.length;
    writeFileSync(join(OUT, `${region}-${layer}.bin`), gz);
    layers[layer] = { bytes: gz.length, parts };
    console.log(`${region}-${layer}`.padEnd(18), `${parts.length} parts`.padEnd(10), `${Math.round(parts.reduce((a, p) => a + p.i / 3, 0))} triangles`.padEnd(18), `${(gz.length / 1024).toFixed(0)} KB`);
  }
  // what the camera frames, in millimetres
  const u = (names) => names.map((n) => boxes[n]).filter(Boolean).reduce((a, b) => ({ lo: a.lo.map((x, i) => Math.min(x, b.lo[i])), hi: a.hi.map((x, i) => Math.max(x, b.hi[i])) }));
  const f = def.focus, B = (n) => boxes[`right ${n}`];
  let box;
  if (f === "elbow") { const h = B("humerus"), r = B("radius"), z = r.hi[2]; box = { lo: [r.lo[0] - 5, h.lo[1], z - 85], hi: [h.hi[0] - 20, h.hi[1], z + 85] }; }
  else if (f === "hip") { const p = B("hip bone"), h = B("femur"); box = { lo: [h.lo[0], p.lo[1], h.hi[2] - 170], hi: [p.hi[0] + 30, p.hi[1], p.hi[2]] }; }
  else if (f === "knee") { const h = B("femur"), t = B("tibia"); box = { lo: [t.lo[0], h.lo[1], t.hi[2] - 110], hi: [t.hi[0], h.hi[1], h.lo[2] + 120] }; }
  else box = u(f ?? Object.keys(boxes));
  manifest.regions[region] = { box: [...box.lo, ...box.hi].map(Math.round), layers };
}
if (missing.length) { console.error("not in BodyParts3D:", [...new Set(missing)].join("; ")); process.exit(1); }
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest));
console.log(`total ${(total / 1048576).toFixed(2)} MB; positions stored to within ${worst.toFixed(3)} mm of the simplified mesh`);
