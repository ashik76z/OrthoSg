'use strict';
// OrthoSG Draw-the-Line drills: geometry, scenarios and scoring. Pure functions, no page, no storage, no network.
// Every figure is drawn from real adult bone shapes (BodyParts3D) in one fixed standard view, and its landmarks are measured from the
// same shapes (landmarks.js, written by tools/atlas3d/lab.build.mjs), so picture and score cannot drift apart. The growth plates, the
// fracture and each displacement are illustration: they are placed by hand on normal adult bones. Not a radiograph. Definitions follow the
// OrthoSG Atlas pages approved on 16 Dec 2026 or the PubMed records in SOURCES, opened on 19 Dec 2026.
// DRAFT FOR CLINICIAN REVIEW.
(function (root) {
  const FIG = typeof module === 'object' && module.exports ? require('./landmarks.js') : root.OSG_FIGURES;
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
  // Practice levels. Standard keeps the tolerances above; Exam tightens them. The traced Shenton arc is scored leniently.
  const LEVELS = {
    standard: { label: 'Standard', angle: 5, offset: 10, cobb: 5, arc: 15 },
    exam: { label: 'Exam', angle: 3, offset: 6, cobb: 3, arc: 9 },
    // Varied keeps the Standard tolerances but mirrors and rescales each figure (see variant below)
    varied: { label: 'Varied', angle: 5, offset: 10, cobb: 5, arc: 15, vary: true },
  };
  const tolFor = (level) => LEVELS[level] || LEVELS.standard;
  /** the tolerance sentence shown under the stage */
  function tolNote(level) {
    const t = tolFor(level);
    return `${t.label} level. A line passes within ${t.angle}\u00b0 of the reference direction and ${t.offset} units of its midpoint on a 400-unit figure. ` +
      `The Cobb angle passes within ${t.cobb}\u00b0 once both end vertebrae are right. A traced Shenton arc passes within ${t.arc} units of the smooth arc on average.` +
      (t.vary ? ` Each figure is mirrored left to right at random and drawn at ${Math.round(VARY.min * 100)} to ${Math.round(VARY.max * 100)}% of its size; the unit limits scale with it.` : '');
  }
  function scoreLine(drawn, ref, tol = TOL) {
    if (!drawn || len(sub(drawn[1], drawn[0])) < 10) return { valid: false };
    const angleError = angleDiff(lineAngle(drawn[0], drawn[1]), lineAngle(ref[0], ref[1]));
    const offset = perpDist(mid(ref[0], ref[1]), drawn[0], drawn[1]);
    return { valid: true, angleError: round1(angleError), offset: round1(offset), pass: angleError <= tol.angle && offset <= tol.offset };
  }

  // ---------- moving a piece of the figure ----------
  // Every case is made by turning and sliding whole pieces of bone within the plane of the film, so angles on the picture stay true.
  // A move is an SVG matrix [a b c d e f]; a scenario's `pose` lists the pieces in drawing order with their moves.
  const STAY = Object.freeze([1, 0, 0, 1, 0, 0]);
  /** turn by d degrees (clockwise on screen) about c, then slide by (tx, ty) */
  function move(d, c = { x: 0, y: 0 }, tx = 0, ty = 0) { const C = Math.cos(rad(d)), S = Math.sin(rad(d)); return [C, S, -S, C, c.x - C * c.x + S * c.y + tx, c.y - S * c.x - C * c.y + ty]; }
  /** first b, then a */
  const chain = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const mpt = (m, p) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });

  // ---------- drills ----------
  // Klein's line: along the superior border of the femoral neck on the AP; classically abnormal if it misses the epiphysis.
  // The reference is a line fitted to the upper border of the neck. The epiphysis slides down and in along the growth plate.
  function klein(seed) {
    const r = rng(seed), H = FIG.hip, tilt = between(r, -6, 6); // the whole femur, turned about the centre of the head
    const slip = r() < 0.5 ? between(r, 0, KLEIN_SLIP.meets) : between(r, KLEIN_SLIP.misses, KLEIN_SLIP.most);
    const femur = move(tilt, H.head), epi = chain(femur, move(0, undefined, slip * H.down.x, slip * H.down.y));
    const ref = H.neckTop.map((p) => mpt(femur, p)), ring = H.epiphysis.map((p) => mpt(epi, p));
    const sc = { id: 'klein', seed, ref, epiphysis: { c: mpt(epi, H.head), ring }, slip, tilt, pose: [['pelvis', STAY], ['neck', femur], ['epi', epi]] };
    return { ...sc, answer: kleinReading(sc) };
  }
  const KLEIN_SLIP = { meets: 9, misses: 19, most: 38 }; // stage units; 2.45 units are 1 mm of adult bone
  /** how far the epiphysis reaches beyond the line on the trochanteric side, in units; negative when it falls short */
  function kleinOverlap(sc) {
    const [a, b] = sc.ref, side = Math.sign(signedDist(sc.epiphysis.c, a, b)) || 1;
    return Math.max(...sc.epiphysis.ring.map((p) => -side * signedDist(p, a, b)));
  }

  // Anterior humeral line on a true lateral: where does it cross the capitellum?
  // The reference is a line fitted to the anterior cortex. The distal fragment turns and slides at a supracondylar fracture.
  function ahl(seed) {
    const r = rng(seed), E = FIG.ahl, R = E.capitellum.r, whole = move(between(r, -6, 6), { x: 170, y: 200 });
    let k = between(r, -1.3, 1.3); // where the capitellar centre should sit, in radii: + in front of the line
    for (const edge of [-1, -1 / 3, 1 / 3, 1]) if (Math.abs(k - edge) < 0.07) k = edge + (k < edge ? -0.07 : 0.07); // no hair's-breadth answers
    const need = k * R - signedDist(E.capitellum.c, ...E.cortex), turn = Math.max(-24, Math.min(24, -0.7 * need));
    const bent = move(turn, E.fracture), v = sub(E.cortex[1], E.cortex[0]), L = len(v), n = { x: v.y / L, y: -v.x / L }; // n points forwards
    const slide = k * R - signedDist(mpt(bent, E.capitellum.c), ...E.cortex), distal = chain(whole, move(turn, E.fracture, slide * n.x, slide * n.y));
    const ref = E.cortex.map((p) => mpt(whole, p)), c = mpt(distal, E.capitellum.c);
    return { id: 'ahl', seed, ref, capitellum: { c, r: R }, answer: ahlThird(signedDist(c, ...ref), R), pose: [['ulna', distal], ['distal', distal], ['shaft', whole], ['radius', distal]] };
  }
  /** Which third of the capitellum the line crosses. d is the signed distance of the capitellar centre from the line,
   *  positive when the centre lies anterior to the line (the line then crosses the posterior part). */
  function ahlThird(d, radius) {
    if (Math.abs(d) > radius) return 'misses';
    if (Math.abs(d) <= radius / 3) return 'middle';
    return d > 0 ? 'posterior' : 'anterior';
  }

  // Cobb angle: angle between the superior endplate of the upper end vertebra and the inferior endplate of the lower end vertebra.
  // The end vertebrae are the most tilted at each end of the curve. The figure adds vertebrae above and below the curve whose
  // tilt tapers back towards 0, so choosing the end vertebrae is part of the drill.
  // Each vertebra has its own two endplates, measured on its own body: v places them (x, y, tilt, k units per mm, flip when mirrored).
  /** endplate segment of a vertebra: 'sup' (upper) or 'inf' (lower) */
  function endplate(v, edge) {
    const C = Math.cos(rad(v.tilt)) * v.k, S = Math.sin(rad(v.tilt)) * v.k;
    const e = BODY[v.name][edge].map((p) => { const x = v.flip ? -p.x : p.x; return { x: v.x + C * x - S * p.y, y: v.y + S * x + C * p.y }; });
    return v.flip ? [e[1], e[0]] : e;
  }
  const BODY = Object.fromEntries(FIG.cobb.vertebrae.map((b) => [b.name, b]));
  /** the four corners of a vertebral body, for outlines and highlights */
  function vertebraCorners(v) { const s = endplate(v, 'sup'), i = endplate(v, 'inf'); return [s[0], s[1], i[1], i[0]]; }
  /** indices of the end vertebrae: most tilted one way (upper end) and most tilted the other way (lower end) */
  function endVertebrae(vb) {
    const s = Math.sign(vb[0].tilt) || 1; let upper = 0, lower = 0;
    vb.forEach((v, i) => { if (s * v.tilt > s * vb[upper].tilt) upper = i; if (s * v.tilt < s * vb[lower].tilt) lower = i; });
    return { upper, lower };
  }
  function cobb(seed) {
    const r = rng(seed);
    const sign = r() < 0.5 ? 1 : -1; // which way the curve is convex
    const top = between(r, 10, 22), bottom = between(r, 10, 22);
    const span = 5 + Math.floor(r() * 3); // steps from the upper to the lower end vertebra, 5 to 7
    let n = 11 + Math.floor(r() * 3), rest = n - 1 - span; // 11 to 13 vertebrae; rest sit above or below the curve
    if (rest > 6) { n -= rest - 6; rest = 6; }
    const lo = Math.max(1, rest - 3), hi = Math.min(3, rest - 1);
    const upper = lo + Math.floor(r() * (hi - lo + 1)), lower = upper + span;
    const tilts = [];
    for (let i = 0; i < n; i++) {
      let t;
      if (i < upper) t = top * Math.pow(0.5, upper - i); // tapers back towards 0 above the curve
      else if (i > lower) t = -bottom * Math.pow(0.5, i - lower); // and below it
      else t = top + (-bottom - top) * ((i - upper) / span);
      tilts.push(sign * t);
    }
    // stack the bodies from the top with the real disc height between them, each disc space halfway between its neighbours in tilt
    const names = FIG.cobb.vertebrae.slice(-n).map((b) => b.name), vb = [];
    names.forEach((name, i) => {
      const v = { name, x: 0, y: 0, tilt: tilts[i], k: 1 };
      if (i) { const p = mid(...endplate(vb[i - 1], 'inf')), q = mid(...endplate(v, 'sup')), t = rad((tilts[i - 1] + tilts[i]) / 2), g = BODY[name].gap; v.x = p.x - g * Math.sin(t) - q.x; v.y = p.y + g * Math.cos(t) - q.y; }
      vb.push(v);
    });
    const all = vb.flatMap(vertebraCorners), box = (a) => [Math.min(...all.map((p) => p[a])), Math.max(...all.map((p) => p[a]))], [x0, x1] = box('x'), [y0, y1] = box('y');
    const k = 334 / (y1 - y0); for (const v of vb) { v.x = 205 + k * (v.x - (x0 + x1) / 2); v.y = 40 + k * (v.y - y0); v.k = k; }
    const refTop = endplate(vb[upper], 'sup'), refBottom = endplate(vb[lower], 'inf');
    const place = vb.map((v) => [v.name, chain([k, 0, 0, k, v.x, v.y], move(v.tilt))]);
    return { id: 'cobb', seed, vertebrae: vb, upper, lower, refTop, refBottom, cobb: round1(angleBetween(refTop, refBottom)), pose: [...place, ...place.map(([id, m]) => [`${id}f`, m])] };
  }
  /** shortest distance from point c to the segment pq */
  function segDist(c, p, q) {
    const v = sub(q, p), L2 = v.x * v.x + v.y * v.y; if (L2 === 0) return len(sub(c, p));
    const t = Math.max(0, Math.min(1, ((c.x - p.x) * v.x + (c.y - p.y) * v.y) / L2));
    return len(sub(c, { x: p.x + t * v.x, y: p.y + t * v.y }));
  }
  /** which vertebra and endplate a drawn line sits on: distance from each endplate midpoint to the drawn segment,
   *  plus the angle between them in degrees (1 unit per degree), lowest wins */
  function nearestVertebra(line, vb) {
    let best = null;
    vb.forEach((v, i) => ['sup', 'inf'].forEach((edge) => {
      const ep = endplate(v, edge);
      const cost = segDist(mid(ep[0], ep[1]), line[0], line[1]) + angleDiff(lineAngle(line[0], line[1]), lineAngle(ep[0], ep[1]));
      if (!best || cost < best.cost) best = { index: i, edge, cost };
    }));
    return { index: best.index, edge: best.edge };
  }
  function scoreCobb(lines, sc, tol = 5) {
    if (!lines || lines.length !== 2 || lines.some((l) => !l || len(sub(l[1], l[0])) < 10)) return { valid: false };
    const [hiLine, loLine] = [...lines].sort((a, b) => mid(a[0], a[1]).y - mid(b[0], b[1]).y);
    const measured = round1(angleBetween(lines[0], lines[1]));
    const error = round1(Math.abs(measured - sc.cobb));
    const u = nearestVertebra(hiLine, sc.vertebrae), l = nearestVertebra(loLine, sc.vertebrae);
    const upper = { chosen: u.index, edge: u.edge, correct: sc.upper, ok: u.index === sc.upper, edgeOk: u.edge === 'sup', line: hiLine };
    const lower = { chosen: l.index, edge: l.edge, correct: sc.lower, ok: l.index === sc.lower, edgeOk: l.edge === 'inf', line: loLine };
    return { valid: true, measured, reference: sc.cobb, error, upper, lower, count: sc.vertebrae.length, tol, pass: upper.ok && lower.ok && error <= tol };
  }
  /** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th, 21st */
  function ordinal(n) { const t = n % 100; if (t >= 11 && t <= 13) return `${n}th`; return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); }
  /** plain-language feedback for a Cobb attempt, vertebrae counted from the top for the upper line and from the bottom for the lower */
  function cobbFeedback(r) {
    if (!r || !r.valid) return ['Draw both lines before checking.'];
    const fromTop = (i) => ordinal(i + 1), fromBottom = (i) => ordinal(r.count - i);
    const out = [];
    out.push(r.upper.ok ? `Your upper line is on the most tilted vertebra at the top of the curve, the ${fromTop(r.upper.correct)} from the top.`
      : `Your upper line sits on the ${fromTop(r.upper.chosen)} vertebra from the top; the most tilted is the ${fromTop(r.upper.correct)}.`);
    out.push(r.lower.ok ? `Your lower line is on the most tilted vertebra at the bottom of the curve, the ${fromBottom(r.lower.correct)} from the bottom.`
      : `Your lower line sits on the ${fromBottom(r.lower.chosen)} vertebra from the bottom; the most tilted is the ${fromBottom(r.lower.correct)}.`);
    if (r.upper.ok && !r.upper.edgeOk) out.push('Use the upper endplate of the top vertebra; your line is on its lower endplate.');
    if (r.lower.ok && !r.lower.edgeOk) out.push('Use the lower endplate of the bottom vertebra; your line is on its upper endplate.');
    out.push(`Your angle ${r.measured}\u00b0; reference ${r.reference}\u00b0; difference ${r.error}\u00b0. ${r.error <= r.tol ? 'Within' : 'Outside'} ${r.tol}\u00b0.`);
    out.push(r.pass ? 'Pass: right end vertebrae and within tolerance.' : 'Not yet: a pass needs both end vertebrae right and the angle within tolerance.');
    return out;
  }

  // Baumann (humerocapitellar) angle on the AP: humeral shaft axis against the lateral condylar physis.
  const BAUMANN_NORMAL = { mean: 72, sd: 4, low: 64, high: 81 }; // Williamson 1992 abstract, 114 children aged 2 to 13
  // The growth plate is drawn on the adult bone at 72\u00b0 to the shaft; everything below the fracture then turns to the angle wanted.
  function baumann(seed) {
    const r = rng(seed), B = FIG.baumann, whole = move(between(r, -6, 6), { x: 200, y: 200 }), angle = Math.round(between(r, 58, 88));
    const rest = angleBetween(B.shaft, B.physis), distal = chain(whole, move(angle - rest, B.fracture)); // clockwise lays the plate flatter: a larger angle, varus
    const shaft = B.shaft.map((p) => mpt(whole, p)), physis = B.physis.map((p) => mpt(distal, p));
    const pose = ['ulna', 'radius', 'cart', 'cap', 'meta'].map((id) => [id, distal]).concat([['shaft', whole]]);
    return { id: 'baumann', seed, shaft, physis, baumann: round1(angleBetween(shaft, physis)), within95: angle >= BAUMANN_NORMAL.low && angle <= BAUMANN_NORMAL.high, pose };
  }

  // Shenton's line: the arc along the top of the obturator foramen should continue smoothly into the inferior femoral neck.
  // Both borders are measured from the outlines of the bones; the femur moves up and out by `shift` units when the line is broken.
  const SHENTON = FIG.hip.shenton; // smooth arc as two quadratics (start, control, end), and the inferior neck of the unshifted femur
  function shenton(seed) {
    const r = rng(seed);
    const shift = round1(r() < 0.5 ? between(r, 0, 3) : between(r, 12, 30)); // femur displaced upwards and outwards
    const dx = round1(shift * 0.6), femur = move(0, undefined, dx, -shift);
    return { id: 'shenton', seed, shift, dx, dy: -shift, answer: shift > 6 ? 'broken' : 'intact', pose: [['pelvis', STAY], ['neck', femur], ['epi', femur]] };
  }
  /** point at t on the quadratic p0, c, p2 */
  const quadPoint = (p0, c, p2, t) => ({ x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * c.x + t * t * p2.x, y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * c.y + t * t * p2.y });
  function sampleQuad(p0, c, p2, n = 16) { const pts = []; for (let i = 0; i <= n; i++) pts.push(quadPoint(p0, c, p2, i / n)); return pts; }
  /** control point that makes the quadratic pass through m at t = 0.5, so the middle handle sits on the curve */
  const controlThrough = (p0, m, p2) => ({ x: 2 * m.x - (p0.x + p2.x) / 2, y: 2 * m.y - (p0.y + p2.y) / 2 });
  /** shortest distance from point c to a polyline */
  function polyDist(c, pts) { let d = Infinity; for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(c, pts[i - 1], pts[i])); return d; }
  /** the smooth reference arc as a polyline */
  const shentonRef = (v) => { const pts = [...sampleQuad(...SHENTON.medial), ...sampleQuad(...SHENTON.lateral).slice(1)]; return v ? pts.map((p) => vpt(p, v)) : pts; };
  /** lenient score for a traced arc (three handles: start, a point on the curve, end): mean distance both ways between
   *  the traced arc and the reference, so a short arc in the right place does not pass */
  function scoreArc(handles, ref = shentonRef(), tol = 15) {
    if (!handles || handles.length !== 3 || len(sub(handles[2], handles[0])) < 20) return { valid: false };
    const mine = sampleQuad(handles[0], controlThrough(...handles), handles[2], 24);
    const a = mine.reduce((s, p) => s + polyDist(p, ref), 0) / mine.length;
    const b = ref.reduce((s, p) => s + polyDist(p, mine), 0) / ref.length;
    const meanDist = round1((a + b) / 2);
    return { valid: true, meanDist, pass: meanDist <= tol };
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

  /** the six centres on the AP elbow, as ellipses on the stage; the trochlea has two parts */
  const critoe = () => ({ id: 'critoe', centres: FIG.critoe.centres, pose: FIG.critoe.parts.map((p) => [p.id, STAY]) });

  /** outline of the humeral shaft drawn around its axis, 46 units wide */
  function baumannBand(sc) {
    const [s1, s2] = sc.shaft, v = sub(s2, s1), L = len(v), n = { x: -v.y / L, y: v.x / L };
    return [{ x: s1.x + 23 * n.x, y: s1.y + 23 * n.y }, { x: s2.x + 23 * n.x, y: s2.y + 23 * n.y }, { x: s2.x - 23 * n.x, y: s2.y - 23 * n.y }, { x: s1.x - 23 * n.x, y: s1.y - 23 * n.y }];
  }
  /** the centre(s) that come next in the usual order, given those already tapped */
  function critoeNext(tapped = []) {
    const left = CRITOE.filter((k) => !tapped.includes(k)); if (!left.length) return [];
    const pair = ['trochlea', 'olecranon'];
    return pair.includes(left[0]) ? left.filter((k) => pair.includes(k)) : [left[0]];
  }

  // ---------- teaching aids: hints and worked demonstrations (they restate the definitions above, nothing new) ----------
  const HINTS = {
    klein: 'Klein\u2019s line runs along the superior border of the femoral neck on the AP view.',
    ahl: 'The anterior humeral line runs along the anterior cortex of the humerus on the true lateral.',
    cobb: 'Find the most tilted vertebra at each end of the curve. One line goes along the upper endplate of the top one, the other along the lower endplate of the bottom one.',
    baumann: 'One line follows the long axis of the humeral shaft; the other runs along the lateral condylar physis.',
    shenton: 'Shenton\u2019s line follows the top of the obturator foramen and should continue smoothly into the inferior femoral neck.',
    critoe: 'CRITOE: capitellum, radial head, internal (medial) epicondyle, trochlea, olecranon, external (lateral) epicondyle. Trochlea and olecranon may come in either order.',
  };
  const hintText = (drill) => HINTS[drill] || '';
  /** shapes to highlight for the second hint: the structure to draw along. Shapes: line, poly, circle, quad, centre */
  function baseHintGlow(sc, tapped = []) {
    switch (sc.id) {
      case 'klein': return [{ type: 'line', p: sc.ref[0], q: sc.ref[1] }];
      case 'ahl': return [{ type: 'line', p: sc.ref[0], q: sc.ref[1] }];
      case 'cobb': return [sc.upper, sc.lower].map((i) => ({ type: 'poly', pts: vertebraCorners(sc.vertebrae[i]) }));
      case 'baumann': return [{ type: 'poly', pts: baumannBand(sc) }, { type: 'line', p: sc.physis[0], q: sc.physis[1] }];
      case 'shenton': return [{ type: 'quad', pts: SHENTON.medial }, { type: 'quad', pts: SHENTON.neckBorder.map((p) => ({ x: p.x + sc.dx, y: p.y + sc.dy })) }];
      case 'critoe': return critoeNext(tapped).map((key) => ({ type: 'centre', key }));
      default: return [];
    }
  }
  /** worked demonstration: 2 to 4 steps, each with a caption and what to add to the figure (lines, quads, glows, centre labels) */
  function baseDemoSteps(sc) {
    const L = (p, q) => ({ type: 'line', p, q });
    switch (sc.id) {
      case 'klein': return [
        { caption: 'Find the superior border of the femoral neck.', glow: [L(...sc.ref)] },
        { caption: 'Draw Klein\u2019s line along it.', draw: [L(...sc.ref)] },
        { caption: 'Then see whether the line meets the epiphysis.', glow: [{ type: 'poly', pts: sc.epiphysis.ring }] }];
      case 'ahl': return [
        { caption: 'Find the anterior cortex of the humerus.', glow: [L(...sc.ref)] },
        { caption: 'Draw the anterior humeral line along it.', draw: [L(...sc.ref)] },
        { caption: 'Then see where it crosses the capitellum.', glow: [{ type: 'circle', c: sc.capitellum.c, r: sc.capitellum.r }] }];
      case 'cobb': return [
        { caption: 'Pick the most tilted vertebra at each end of the curve.', glow: baseHintGlow(sc) },
        { caption: 'Draw a line along the upper endplate of the top one.', draw: [L(...sc.refTop)] },
        { caption: 'Draw a line along the lower endplate of the bottom one.', draw: [L(...sc.refBottom)] },
        { caption: `The Cobb angle is the angle between the two lines: ${sc.cobb}\u00b0.` }];
      case 'baumann': return [
        { caption: 'Draw the long axis of the humeral shaft.', draw: [L(...sc.shaft)] },
        { caption: 'Draw a line along the lateral condylar physis.', draw: [L(...sc.physis)] },
        { caption: `Baumann\u2019s angle is the angle between them: ${sc.baumann}\u00b0.` }];
      case 'shenton': return [
        { caption: 'Follow the top of the obturator foramen.', draw: [{ type: 'quad', pts: SHENTON.medial }] },
        { caption: 'Carry the arc on into the inferior femoral neck.', draw: [{ type: 'quad', pts: SHENTON.lateral }] },
        { caption: 'Check whether the femoral neck continues that smooth arc.', glow: [{ type: 'quad', pts: SHENTON.neckBorder.map((p) => ({ x: p.x + sc.dx, y: p.y + sc.dy })) }] }];
      case 'critoe': return [
        { caption: 'Capitellum first, then the radial head.', label: [['capitellum', '1'], ['radialHead', '2']] },
        { caption: 'Then the medial epicondyle.', label: [['medialEpicondyle', '3']] },
        { caption: 'Then the trochlea and the olecranon, in either order.', label: [['trochlea', '4/5'], ['olecranon', '4/5']] },
        { caption: 'The lateral epicondyle comes last.', label: [['lateralEpicondyle', '6']] }];
      default: return [];
    }
  }

  // ---------- Varied level: each figure mirrored left to right and scaled about the centre of the 400-unit stage ----------
  // A rendering and ground-truth transform only. Every scenario keeps its answer; the transformed scenario carries the
  // same geometry the page draws, so scoring stays exact. Lengths scale with the figure, angles do not change.
  const STAGE_CENTRE = 200;
  const VARY = { min: 0.85, max: 1.15 };
  const IDENTITY = Object.freeze({ mirror: false, scale: 1 });
  /** the mirror and scale for a seed: independent of the scenario's own random draws */
  function variant(seed) {
    const r = rng((seed >>> 0) ^ 0x2545f491);
    const mirror = r() < 0.5;
    return { mirror, scale: Math.round(between(r, VARY.min, VARY.max) * 100) / 100 };
  }
  const isIdentity = (v) => !v || (!v.mirror && v.scale === 1);
  /** a point under the variant: mirrored about x = 200 when mirror is set, then scaled about (200, 200) */
  function vpt(p, v) {
    if (isIdentity(v)) return { x: p.x, y: p.y };
    const m = v.mirror ? -1 : 1;
    return { x: STAGE_CENTRE + m * v.scale * (p.x - STAGE_CENTRE), y: STAGE_CENTRE + v.scale * (p.y - STAGE_CENTRE) };
  }
  /** the same transform as an SVG matrix(a b c d e f), for drawing the untransformed figure */
  function variantMatrix(v) {
    const s = isIdentity(v) ? 1 : v.scale, a = (v && v.mirror ? -1 : 1) * s;
    return [a, 0, 0, s, STAGE_CENTRE * (1 - a), STAGE_CENTRE * (1 - s)];
  }
  /** tolerances in units grow or shrink with the figure; angle limits do not */
  function scaledTol(t, scale = 1) { return { ...t, offset: t.offset * scale, arc: t.arc * scale }; }
  /** a hint or demonstration shape under the variant */
  function vShape(s, v) {
    const P = (p) => vpt(p, v), k = isIdentity(v) ? 1 : v.scale;
    switch (s.type) {
      case 'line': return { ...s, p: P(s.p), q: P(s.q) };
      case 'poly': case 'quad': return { ...s, pts: s.pts.map(P) };
      case 'circle': return { ...s, c: P(s.c), r: s.r * k };
      default: return { ...s };
    }
  }
  /** the scenario as drawn under the variant. `base` keeps the untransformed scenario for drawing inside a matrix */
  function applyVariant(sc, v = IDENTITY) {
    const P = (p) => vpt(p, v), L = (l) => l.map(P), k = isIdentity(v) ? 1 : v.scale;
    const out = { ...sc, variant: { mirror: !!(v && v.mirror), scale: k }, base: sc };
    switch (sc.id) {
      case 'klein': out.ref = L(sc.ref); out.epiphysis = { c: P(sc.epiphysis.c), ring: L(sc.epiphysis.ring) }; break;
      case 'ahl': out.ref = L(sc.ref); out.capitellum = { c: P(sc.capitellum.c), r: sc.capitellum.r * k }; break;
      case 'cobb':
        out.vertebrae = sc.vertebrae.map((b) => ({ ...b, ...P(b), tilt: v && v.mirror ? -b.tilt : b.tilt, k: b.k * k, flip: !!(v && v.mirror) }));
        out.refTop = L(sc.refTop); out.refBottom = L(sc.refBottom); break;
      case 'baumann': out.shaft = L(sc.shaft); out.physis = L(sc.physis); break;
      default: break;
    }
    return out;
  }
  /** Klein's reading from the drawn geometry: a similarity transform keeps it */
  const kleinReading = (sc) => (kleinOverlap(sc) > 0 ? 'intersects' : 'misses');
  /** AHL reading from the drawn geometry. Mirroring swaps which side is anterior, so the signed distance flips with it */
  const ahlReading = (sc) => ahlThird((sc.variant && sc.variant.mirror ? -1 : 1) * signedDist(sc.capitellum.c, ...sc.ref), sc.capitellum.r);
  /** Shenton overlays under the variant: the smooth arc as two quadratics and the inferior neck of this figure */
  function shentonOverlay(sc) {
    const v = sc.variant, P = (p) => vpt(p, v);
    return { medial: SHENTON.medial.map(P), lateral: SHENTON.lateral.map(P), neck: SHENTON.neckBorder.map((p) => P({ x: p.x + sc.dx, y: p.y + sc.dy })) };
  }
  // Orientation labels and the side marker. On an AP displayed in the usual way (patient facing the viewer), a limb whose
  // medial side is on the viewer's left is the patient's LEFT limb, so the unmirrored AP figures are labelled left (marker L).
  // The spine is seen from the front in the same way, so the marker on the viewer's right is always L: mirroring
  // turns the curve to the other side of the same patient-facing view. The lateral elbow is a right elbow.
  // A mirrored limb swaps right and left and reverses the direction label.
  const FIGURE_LABELS = {
    klein: { view: (w) => `AP, ${w} hip`, axis: ['MEDIAL', 'LATERAL'], side: 'L' },
    ahl: { view: (w) => `True lateral, ${w} elbow at 90\u00b0`, axis: ['POSTERIOR', 'ANTERIOR'], side: 'R' },
    cobb: { view: () => 'AP spine, seen from the front', axis: null, side: 'L' },
    baumann: { view: (w) => `AP, ${w} elbow`, axis: ['MEDIAL', 'LATERAL'], side: 'L' },
    shenton: { view: (w) => `AP, ${w} hip`, axis: ['MEDIAL', 'LATERAL'], side: 'L' },
    critoe: { view: (w) => `AP, ${w} elbow. All six centres drawn`, axis: ['MEDIAL', 'LATERAL'], side: 'L' },
  };
  /** view line, direction line, marker letter and a plain sentence for screen readers */
  function figureLabel(id, mirror = false) {
    const f = FIGURE_LABELS[id]; if (!f) return null;
    const side = mirror && id !== 'cobb' ? (f.side === 'R' ? 'L' : 'R') : f.side, word = side === 'R' ? 'right' : 'left';
    const ax = f.axis ? (mirror ? [f.axis[1], f.axis[0]] : f.axis) : null;
    const view = f.view(word);
    return { view, axis: ax ? `${ax[0]} \u2190  \u2192 ${ax[1]}` : '', side,
      say: `${view}, marker ${side}${ax ? `; ${ax[0].toLowerCase()} is on the left of the figure, ${ax[1].toLowerCase()} on the right` : ''}.` };
  }

  // ---------- explain the miss: was a failed line mostly off in angle or in position? ----------
  /** one sentence naming the main error of a failed line, each error measured against its own limit.
   *  r is a scoreLine result; what names the line ('shaft line') when a drill has more than one. Null for a pass or no line. */
  function explainMiss(r, tol = TOL, what = '') {
    if (!r || !r.valid || r.pass) return null;
    const A = round1(tol.angle), O = round1(tol.offset), on = what ? ` on the ${what}` : '';
    const angleRatio = r.angleError / tol.angle, offsetRatio = r.offset / tol.offset;
    if (angleRatio >= offsetRatio) return { kind: 'angle', text: `Mostly an angle error${on}: ${r.angleError}\u00b0 off the reference direction (limit ${A}\u00b0), while it passes ${r.offset} units from the reference midpoint (limit ${O}).` };
    if (r.angleError <= tol.angle) return { kind: 'position', text: `Mostly a position error (parallel but shifted)${on}: it passes ${r.offset} units from the reference midpoint (limit ${O}), with the direction only ${r.angleError}\u00b0 off (limit ${A}\u00b0).` };
    return { kind: 'position', text: `Mostly a position error${on}: it passes ${r.offset} units from the reference midpoint (limit ${O}), and the direction is also ${r.angleError}\u00b0 off (limit ${A}\u00b0).` };
  }
  /** hint highlights and worked demonstrations follow the variant of the scenario they are drawn on */
  function hintGlow(sc, tapped = []) { return sc && sc.base ? baseHintGlow(sc.base, tapped).map((s) => vShape(s, sc.variant)) : baseHintGlow(sc, tapped); }
  function demoSteps(sc) {
    if (!sc || !sc.base) return baseDemoSteps(sc);
    const T = (list) => list.map((s) => vShape(s, sc.variant));
    return baseDemoSteps(sc.base).map((st) => ({ ...st, ...(st.glow ? { glow: T(st.glow) } : {}), ...(st.draw ? { draw: T(st.draw) } : {}) }));
  }

  // ---------- visual error: a small arc between the drawn line and the reference direction ----------
  /** arc of radius r centred on the drawn line's midpoint, from the drawn direction to the reference direction */
  function errorArc(drawn, ref, r = 28) {
    const v = mid(drawn[0], drawn[1]);
    const unit = (a, b) => { const d = sub(b, a), L = len(d) || 1; return { x: d.x / L, y: d.y / L }; };
    const u1 = unit(drawn[0], drawn[1]); let u2 = unit(ref[0], ref[1]);
    if (u1.x * u2.x + u1.y * u2.y < 0) u2 = { x: -u2.x, y: -u2.y }; // compare like with like: the acute angle
    const at = (u, k) => ({ x: v.x + k * u.x, y: v.y + k * u.y });
    const p1 = at(u1, r), p2 = at(u2, r), sweep = u1.x * u2.y - u1.y * u2.x > 0 ? 1 : 0;
    let b = { x: u1.x + u2.x, y: u1.y + u2.y }; const bl = len(b) || 1; b = { x: b.x / bl, y: b.y / bl };
    const lab = at(b, r + 16), label = { x: Math.max(14, Math.min(386, lab.x)), y: Math.max(14, Math.min(390, lab.y)) };
    const deg = round1(angleDiff(lineAngle(drawn[0], drawn[1]), lineAngle(ref[0], ref[1])));
    const f = (n) => n.toFixed(1);
    return { v, p1, p2, sweep, r, deg, label, stub: [v, at(u2, r + 10)], d: `M ${f(p1.x)} ${f(p1.y)} A ${r} ${r} 0 0 ${sweep} ${f(p2.x)} ${f(p2.y)}` };
  }

  // ---------- session tally (in memory only; the page keeps it in a variable) ----------
  const newTally = () => ({});
  const emptyRow = () => ({ attempts: 0, passes: 0, hinted: 0, shown: 0, streak: 0, best: 0, errSum: 0, errN: 0 });
  /** record one attempt. mode: 'scored', 'hinted' (counts, but a hinted pass does not build the streak) or 'shown' (does not count) */
  function recordAttempt(tally, drill, { mode = 'scored', pass = false, angleError = null } = {}) {
    const row = { ...(tally[drill] || emptyRow()) };
    if (mode === 'shown') { row.shown += 1; return { ...tally, [drill]: row }; }
    row.attempts += 1;
    if (pass) row.passes += 1;
    if (mode === 'hinted') { row.hinted += 1; if (!pass) row.streak = 0; }
    else { row.streak = pass ? row.streak + 1 : 0; row.best = Math.max(row.best, row.streak); }
    if (typeof angleError === 'number' && Number.isFinite(angleError)) { row.errSum += angleError; row.errN += 1; }
    return { ...tally, [drill]: row };
  }
  /** summary of one drill: counts, streaks and mean angle error (null when no angle was measured) */
  function tallyRow(tally, drill) {
    const r = tally[drill] || emptyRow();
    return { attempts: r.attempts, passes: r.passes, hinted: r.hinted, shown: r.shown, streak: r.streak, best: r.best, meanError: r.errN ? round1(r.errSum / r.errN) : null };
  }

  const api = { SOURCES, TOL, BAUMANN_NORMAL, CRITOE, lineAngle, angleDiff, signedDist, perpDist, angleBetween, rng, scoreLine,
    klein, kleinOverlap, move, chain, mpt, critoe, ahl, ahlThird, cobb, scoreCobb, baumann, shenton, scoreCritoe,
    LEVELS, tolFor, tolNote, endplate, vertebraCorners, endVertebrae, segDist, nearestVertebra, ordinal, cobbFeedback,
    SHENTON, quadPoint, sampleQuad, controlThrough, polyDist, shentonRef, scoreArc, baumannBand, critoeNext,
    hintText, hintGlow, demoSteps, errorArc, newTally, recordAttempt, tallyRow,
    VARY, IDENTITY, variant, vpt, variantMatrix, scaledTol, vShape, applyVariant, kleinReading, ahlReading, shentonOverlay, figureLabel, explainMiss };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_DRILLS = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
