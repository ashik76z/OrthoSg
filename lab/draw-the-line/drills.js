'use strict';
// OrthoSG Draw-the-Line drills: geometry, scenarios and scoring. Pure functions, no page, no storage, no network.
// Every figure is an original SCHEMATIC with exact ground truth, not a radiograph. Definitions follow the
// OrthoSG Atlas pages approved on 16 Dec 2026 or the PubMed records in SOURCES, opened on 19 Dec 2026.
// DRAFT FOR CLINICIAN REVIEW.
(function (root) {
  const SOURCES = {
    green2009: { cite: 'Green DW, Mogekwu N, Scher DM, et al. A modification of Klein\u2019s Line to improve sensitivity of the anterior-posterior radiograph in slipped capital femoral epiphysis. J Pediatr Orthop 2009;29(5):449-53.', pmid: '19568015', doi: '10.1097/BPO.0b013e3181aa20cd', via: 'OrthoSG Atlas: SCFE (approved 16 Dec 2026)' },
    herman2009: { cite: 'Herman MJ, Boardman MJ, Hoover JR, Chafetz RS. Relationship of the anterior humeral line to the capitellar ossific nucleus: variability with age. J Bone Joint Surg Am 2009;91(9):2188-93.', pmid: '19723996', doi: '10.2106/JBJS.H.01316', via: 'OrthoSG Atlas: Gartland (approved 16 Dec 2026)' },
    morrissy1990: { cite: 'Morrissy RT, Goldsmith GS, Hall EC, Kehl D, Cowie GH. Measurement of the Cobb angle on radiographs of patients who have scoliosis. Evaluation of intrinsic error. J Bone Joint Surg Am 1990;72(3):320-7.', pmid: '2312527', doi: null },
    williamson1992: { cite: 'Williamson DM, Coates CJ, Miller RK, Cole WG. Normal characteristics of the Baumann (humerocapitellar) angle: an aid in assessment of supracondylar fractures. J Pediatr Orthop 1992;12(5):636-9.', pmid: '1517426', doi: null },
    cheng1998: { cite: 'Cheng JC, Wing-Man K, Shen WY, et al. A new look at the sequential development of elbow-ossification centers in children. J Pediatr Orthop 1998;18(2):161-7.', pmid: '9531396', doi: null, via: 'OrthoSG Atlas: elbow ossification (approved 16 Dec 2026)' },
    atlasDdh: { cite: 'OrthoSG Atlas: DDH radiographic lines and the IHDI grade, approved for publication 16 Dec 2026 (Shenton\u2019s line definition).', pmid: null, doi: null, href: '/atlas/ddh' },
  };

  // ---------- geometry (SVG coordinates: x right, y down) ----------
  const deg = (r) => (r * 180) / Math.PI;
  const rad = (d) => (d * Math.PI) / 180;
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const len = (v) => Math.hypot(v.x, v.y);
  /** direction of the line pq in degrees, 0 to <180 */
  function lineAngle(p, q) { let a = deg(Math.atan2(q.y - p.y, q.x - p.x)) % 180; if (a < 0) a += 180; return a === 180 ? 0 : a; }
  /** smallest difference between two line directions, 0 to 90 */
  function angleDiff(a, b) { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); }
  /** signed perpendicular distance from point c to the infinite line pq */
  function signedDist(c, p, q) { const v = sub(q, p); const L = len(v); if (L === 0) return NaN; return ((c.x - p.x) * v.y - (c.y - p.y) * v.x) / L; }
  const perpDist = (c, p, q) => Math.abs(signedDist(c, p, q));
  /** acute angle between two lines, 0 to 90 */
  const angleBetween = (l1, l2) => angleDiff(lineAngle(l1[0], l1[1]), lineAngle(l2[0], l2[1]));
  const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const round1 = (n) => Math.round(n * 10) / 10;

  // seeded random so a round can be replayed and tested
  function rng(seed) {
    let s = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 2654435761) >>> 0) || 1;
    const next = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < 8; i++) next(); // warm up so neighbouring seeds diverge
    return next;
  }
  const between = (r, a, b) => a + (b - a) * r();

  // ---------- scoring a drawn line against a reference line ----------
  // A line passes when its direction is within angleTol degrees and it runs within offsetTol units of the reference midpoint.
  const TOL = { angle: 5, offset: 10 };
  function scoreLine(drawn, ref, tol = TOL) {
    if (!drawn || len(sub(drawn[1], drawn[0])) < 10) return { valid: false };
    const angleError = angleDiff(lineAngle(drawn[0], drawn[1]), lineAngle(ref[0], ref[1]));
    const offset = perpDist(mid(ref[0], ref[1]), drawn[0], drawn[1]);
    return { valid: true, angleError: round1(angleError), offset: round1(offset), pass: angleError <= tol.angle && offset <= tol.offset };
  }

  // ---------- drills ----------
  // Klein's line: along the superior border of the femoral neck on the AP; classically abnormal if it misses the epiphysis.
  function klein(seed) {
    const r = rng(seed);
    const tilt = between(r, 18, 32); // neck slopes down and out
    const a = { x: 150, y: 170 }, b = { x: a.x + 170 * Math.cos(rad(tilt)), y: a.y + 170 * Math.sin(rad(tilt)) };
    const radius = 52;
    const slip = r() < 0.5 ? between(r, 8, 40) : between(r, 58, 80); // how far the epiphysis centre sits below the line
    // centre placed medial to the neck, offset perpendicular (downwards) from the line by `slip`
    const u = { x: Math.cos(rad(tilt)), y: Math.sin(rad(tilt)) }, n = { x: -u.y, y: u.x };
    const c = { x: a.x - 40 * u.x + slip * n.x, y: a.y - 40 * u.y + slip * n.y };
    const intersects = perpDist(c, a, b) < radius;
    return { id: 'klein', seed, ref: [a, b], epiphysis: { c, r: radius }, answer: intersects ? 'intersects' : 'misses', tilt };
  }

  // Anterior humeral line on a true lateral: where does it cross the capitellum?
  function ahl(seed) {
    const r = rng(seed);
    const tilt = between(r, 84, 96);
    const a = { x: 170, y: 40 }, b = { x: a.x + 190 * Math.cos(rad(tilt)), y: a.y + 190 * Math.sin(rad(tilt)) };
    const radius = 36;
    const u = { x: Math.cos(rad(tilt)), y: Math.sin(rad(tilt)) }, n = { x: -u.y, y: u.x }; // n points anterior (to the right when the line runs down)
    const off = between(r, -1.3, 1.3) * radius; // signed: + capitellar centre anterior of the line
    const c = { x: b.x + 45 * u.x - off * n.x, y: b.y + 45 * u.y - off * n.y };
    const d = signedDist(c, a, b);
    return { id: 'ahl', seed, ref: [a, b], capitellum: { c, r: radius }, answer: ahlThird(d, radius) };
  }
  /** Which third of the capitellum the line crosses. d is the signed distance of the capitellar centre from the line,
   *  positive when the centre lies anterior to the line (the line then crosses the posterior part). */
  function ahlThird(d, radius) {
    if (Math.abs(d) > radius) return 'misses';
    if (Math.abs(d) <= radius / 3) return 'middle';
    return d > 0 ? 'posterior' : 'anterior';
  }

  // Cobb angle: angle between the superior endplate of the upper end vertebra and the inferior endplate of the lower end vertebra.
  function cobb(seed) {
    const r = rng(seed);
    const top = between(r, 8, 22), bottom = -between(r, 8, 22);
    const n = 9, vb = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const tiltDeg = top + (bottom - top) * t; // endplate tilt, degrees
      const x = 200 + 55 * Math.sin(Math.PI * t), y = 30 + i * 38;
      vb.push({ x, y, tilt: tiltDeg });
    }
    const end = (v, edge) => { const half = 28, dy = edge === 'sup' ? -12 : 12, u = { x: Math.cos(rad(v.tilt)), y: Math.sin(rad(v.tilt)) };
      const cx = v.x - dy * u.y, cy = v.y + dy * u.x; return [{ x: cx - half * u.x, y: cy - half * u.y }, { x: cx + half * u.x, y: cy + half * u.y }]; };
    const refTop = end(vb[0], 'sup'), refBottom = end(vb[n - 1], 'inf');
    return { id: 'cobb', seed, vertebrae: vb, refTop, refBottom, cobb: round1(angleBetween(refTop, refBottom)) };
  }
  function scoreCobb(lines, sc, tol = 5) {
    if (!lines || lines.length !== 2 || lines.some((l) => !l || len(sub(l[1], l[0])) < 10)) return { valid: false };
    const measured = round1(angleBetween(lines[0], lines[1]));
    const error = round1(Math.abs(measured - sc.cobb));
    return { valid: true, measured, reference: sc.cobb, error, pass: error <= tol };
  }

  // Baumann (humerocapitellar) angle on the AP: humeral shaft axis against the lateral condylar physis.
  const BAUMANN_NORMAL = { mean: 72, sd: 4, low: 64, high: 81 }; // Williamson 1992 abstract, 114 children aged 2 to 13
  function baumann(seed) {
    const r = rng(seed);
    const shaftTilt = between(r, 84, 96), angle = Math.round(between(r, 58, 88));
    const s1 = { x: 200, y: 30 }, s2 = { x: s1.x + 220 * Math.cos(rad(shaftTilt)), y: s1.y + 220 * Math.sin(rad(shaftTilt)) };
    const physTilt = shaftTilt - angle; // physis line rotated from the shaft axis towards the lateral side
    const pc = { x: s2.x + 40, y: s2.y + 30 }, u = { x: Math.cos(rad(physTilt)), y: Math.sin(rad(physTilt)) };
    const physis = [{ x: pc.x - 50 * u.x, y: pc.y - 50 * u.y }, { x: pc.x + 50 * u.x, y: pc.y + 50 * u.y }];
    return { id: 'baumann', seed, shaft: [s1, s2], physis, baumann: round1(angleBetween([s1, s2], physis)), within95: angle >= BAUMANN_NORMAL.low && angle <= BAUMANN_NORMAL.high };
  }

  // Shenton's line: the arc along the top of the obturator foramen should continue smoothly into the inferior femoral neck.
  function shenton(seed) {
    const r = rng(seed);
    const shift = r() < 0.5 ? between(r, 0, 3) : between(r, 12, 30); // femur displaced upwards and outwards
    return { id: 'shenton', seed, shift: round1(shift), answer: shift > 6 ? 'broken' : 'intact' };
  }

  // CRITOE: order of appearance. Trochlea and olecranon may come in either order (Cheng 1998, as summarised in the Atlas).
  const CRITOE = ['capitellum', 'radialHead', 'medialEpicondyle', 'trochlea', 'olecranon', 'lateralEpicondyle'];
  function scoreCritoe(order) {
    if (!Array.isArray(order) || order.length !== 6 || new Set(order).size !== 6 || !order.every((k) => CRITOE.includes(k))) return { valid: false };
    const firstThree = order.slice(0, 3).join() === 'capitellum,radialHead,medialEpicondyle';
    const middle = new Set(order.slice(3, 5)); const toOk = middle.has('trochlea') && middle.has('olecranon');
    const last = order[5] === 'lateralEpicondyle';
    const medialBeforeTrochlea = order.indexOf('medialEpicondyle') < order.indexOf('trochlea');
    return { valid: true, pass: firstThree && toOk && last, medialBeforeTrochlea };
  }

  const api = { SOURCES, TOL, BAUMANN_NORMAL, CRITOE, lineAngle, angleDiff, signedDist, perpDist, angleBetween, rng, scoreLine,
    klein, ahl, ahlThird, cobb, scoreCobb, baumann, shenton, scoreCritoe };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_DRILLS = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
