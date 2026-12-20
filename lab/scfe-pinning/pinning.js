'use strict';
// OrthoSG SCFE pinning-in-situ simulator: schematic geometry and scoring. Pure functions; no page, no storage, no network.
// SCHEMATIC: a sphere for the epiphysis, a plane for the physis, a cylinder for the neck. Not an anatomical model.
// Units: millimetres. Axes: +x lateral, +y superior, +z anterior. Femoral head centre at the origin.
// The slip is modelled by swinging the neck anteriorly about the head, which gives the same relative
// geometry as the epiphysis slipping posteriorly on the neck.
// Technique facts from Chlebeck 2016, Gourineni 2013 and Merz 2015 (records opened 19 Dec 2026). DRAFT FOR CLINICIAN REVIEW.
(function (root) {
  const SOURCES = {
    chlebeck2016: { cite: 'Chlebeck JD, Birch CE, Lisle JW. Percutaneous in situ fixation of slipped capital femoral epiphysis. JBJS Essent Surg Tech 2016;6(1):e11.', pmid: '30237921', doi: '10.2106/JBJS.ST.O.00013',
      fact: 'Guidewire into the "center-center" of the epiphysis, stopping about 3 mm short of the articular surface; the hip is then taken through full internal and external rotation under fluoroscopy to confirm the joint is not violated.' },
    gourineni2013: { cite: 'Gourineni P. Oblique in situ screw fixation of stable slipped capital femoral epiphysis. J Pediatr Orthop 2013;33(2):135-8.', pmid: '23389566', doi: '10.1097/BPO.0b013e318277d02d',
      fact: 'The usual recommendation is a screw in the centre of the epiphysis, perpendicular to the physis. In 36 stable slips a laterally started screw ending at the apex of the epiphysis, oblique to the physis, caused no screw-related complications (case series).' },
    merz2015: { cite: 'Merz MK, Amirouche F, Solitro GF, Silverstein JA, Surma T, Gourineni PV. Biomechanical comparison of perpendicular versus oblique in situ screw fixation of slipped capital femoral epiphysis. J Pediatr Orthop 2015;35(8):816-20.', pmid: '25526584', doi: '10.1097/BPO.0000000000000379',
      fact: 'In a porcine model of a mild slip, load to failure and stiffness did not differ between an anterior perpendicular screw and a lateral oblique screw aimed at the centre of the head.' },
  };

  const R = 22;          // epiphysis (head) radius, schematic
  const PHYSIS = 8;      // physis plane distance from head centre along the neck axis
  const NECK_R = 14;     // neck radius
  const ENTRY_X = 45;    // reference plane at the base of the neck: wire settings and depth are measured from here
  // Tolerances: centre zone = central third of the head diameter in each view (draft).
  // Tip margin set by the site owner on 19 Dec 2026: at least 5 mm short of the articular surface (stricter than
  // Chlebeck's "about 3 mm"). Upper limit 8 mm keeps the tip well past the physis on this schematic (draft).
  const TOL = { centre: R / 3, tipMin: 5, tipMax: 8, tipTarget: 6 };

  const v = (x, y, z) => ({ x, y, z });
  const add = (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z);
  const scale = (a, k) => v(a.x * k, a.y * k, a.z * k);
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const norm = (a) => Math.hypot(a.x, a.y, a.z);
  const unit = (a) => scale(a, 1 / norm(a));
  const round1 = (n) => Math.round(n * 10) / 10;
  const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;

  /** neck axis (unit, from head centre towards the neck) for a slip angle in degrees */
  function neckAxis(slipDeg) {
    const base = unit(v(1, -0.55, 0));
    const s = rad(slipDeg);
    return unit(v(base.x * Math.cos(s), base.y, base.x * Math.sin(s)));
  }

  /** a wire from the two views: its height on AP (y) and its anterior offset on the lateral (z) where it crosses the reference plane,
   *  and the wire's tilt in each view in degrees (positive = tip rises on AP / tip goes anterior on lateral) */
  function wire({ apY, apDeg, latZ, latDeg }) {
    const my = Math.tan(rad(apDeg)), mz = Math.tan(rad(latDeg));
    const entry = v(ENTRY_X, apY, latZ);
    const dir = unit(v(-1, my, mz)); // travelling medially
    return { entry, dir, apY, apDeg, latZ, latDeg };
  }

  /** the wire settings that run through the head centre along the neck axis for a slip (centre-centre, perpendicular) */
  function idealSettings(slipDeg) {
    const a = neckAxis(slipDeg);
    const k = ENTRY_X / a.x;
    return { apY: round1(a.y * k), apDeg: round1(-deg(Math.atan2(a.y, a.x))), latZ: round1(a.z * k), latDeg: round1(-deg(Math.atan2(a.z, a.x))),
      depth: Math.round(k + R - TOL.tipTarget) };
  }

  /** distance from the head centre to the wire as seen in one view: 'ap' drops z, 'lat' drops y */
  function viewOffset(w, view) {
    const k = view === 'ap' ? 'y' : 'z';
    const px = w.entry.x, pk = w.entry[k], dx = w.dir.x, dk = w.dir[k];
    return Math.abs(px * dk - pk * dx) / Math.hypot(dx, dk);
  }

  /** score a wire advanced `depth` mm from the lateral cortex, for a slip */
  function score(w, depth, slipDeg) {
    if (!w || !(depth >= 0)) return { valid: false };
    const a = neckAxis(slipDeg);
    const tip = add(w.entry, scale(w.dir, depth));
    const tipR = norm(tip);
    const along = dot(tip, a);
    const headSide = along < PHYSIS;
    const gap = R - tipR;                        // > 0 inside the head, < 0 through the articular surface
    const penetrated = headSide && gap < 0;
    const fromAxis = norm(add(tip, scale(a, -along)));
    const neckBreach = !headSide && fromAxis > NECK_R;
    const apOff = viewOffset(w, 'ap'), latOff = viewOffset(w, 'lat');
    const angleToNeck = deg(Math.acos(Math.min(1, Math.abs(dot(w.dir, a)))));
    const crossesPhysis = headSide;
    const hiddenOnStandardViews = penetrated && looksInside(tip, 0) && looksInside(tip, 90);
    return {
      valid: true, tip, gap: round1(gap), penetrated, neckBreach, crossesPhysis,
      apOff: round1(apOff), latOff: round1(latOff), apCentre: apOff <= TOL.centre, latCentre: latOff <= TOL.centre,
      angleToPhysisNormal: round1(angleToNeck),
      tipOk: crossesPhysis && !penetrated && gap >= TOL.tipMin && gap <= TOL.tipMax,
      hiddenOnStandardViews, revealedAt: penetrated ? revealingAngles(tip) : [],
    };
  }

  /** Does a point look inside the head outline with the beam rotated `rotDeg` from AP (0) towards lateral (90)? */
  function looksInside(p, rotDeg) {
    const r = rad(rotDeg);
    const beam = v(0, Math.sin(r), Math.cos(r));
    const off = norm(add(p, scale(beam, -dot(p, beam))));
    return off <= R + 1e-9;
  }
  /** beam angles 0 to 175 in 5-degree steps at which a point outside the head is seen outside it */
  function revealingAngles(p) {
    const out = [];
    for (let d = 0; d < 180; d += 5) if (!looksInside(p, d)) out.push(d);
    return out;
  }

  /** project a 3D point into a 2D view: 'ap' gives (x, y), 'lat' gives (x, z); a number is a beam rotated that many degrees
   *  from AP towards lateral and gives (x, y cos r - z sin r), the same plane looksInside() measures in */
  function project(p, view) {
    if (typeof view === 'number') { const r = rad(view); return { u: p.x, w: p.y * Math.cos(r) - p.z * Math.sin(r) }; }
    return view === 'ap' ? { u: p.x, w: p.y } : { u: p.x, w: p.z };
  }
  /** the physis rim (circle where the physis plane meets the head), sampled for drawing */
  function physisRim(slipDeg, n = 48) {
    const a = neckAxis(slipDeg), c = scale(a, PHYSIS), rr = Math.sqrt(R * R - PHYSIS * PHYSIS);
    const t = Math.abs(a.y) < 0.9 ? v(0, 1, 0) : v(1, 0, 0);
    const u = unit(add(t, scale(a, -dot(t, a)))), w = v(a.y * u.z - a.z * u.y, a.z * u.x - a.x * u.z, a.x * u.y - a.y * u.x);
    const pts = [];
    for (let i = 0; i < n; i++) { const th = (2 * Math.PI * i) / n; pts.push(add(c, add(scale(u, rr * Math.cos(th)), scale(w, rr * Math.sin(th))))); }
    return pts;
  }

  function rng(seed) {
    let s = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 2654435761) >>> 0) || 1;
    const next = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < 8; i++) next();
    return next;
  }
  /** slip-angle ranges (whole degrees) for the case selector. The edges follow the Southwick bands in makeCase():
   *  mild under 30, moderate 30 to 50, severe over 50. The page draws slips of 10 to 60 degrees. */
  const SLIP_MIN = 10, SLIP_MAX = 60;
  const BANDS = { random: [SLIP_MIN, SLIP_MAX], mild: [SLIP_MIN, 29], moderate: [30, 50], severe: [51, SLIP_MAX] };
  const gradeOf = (slip) => (slip < 30 ? 'mild' : slip <= 50 ? 'moderate' : 'severe');
  /** a teaching case: slip angle 10 to 60 degrees (or within one band), graded with the Southwick bands used in the calculators */
  function makeCase(seed, band = 'random') {
    const [lo, hi] = BANDS[band] || BANDS.random;
    const r = rng(seed);
    const slip = Math.min(hi, lo + Math.floor(r() * (hi - lo + 1)));
    return { seed, band: BANDS[band] ? band : 'random', slip, grade: gradeOf(slip) };
  }

  /** Decorative outline of a schematic proximal femur and acetabular roof for one view, in view coordinates (u to the right,
   *  w up; as project()). Rendering only: nothing here is scored or measured. The neck is drawn from the head to the
   *  reference plane at the neck base, where a straight shaft joins it. On the AP view a greater trochanter (lateral,
   *  above the neck base) and a lesser trochanter hint (medial, below it) are added. The roof is an arc around the head
   *  on the side away from the neck (above the head on the AP). */
  function femurOutline(slipDeg, view) {
    const a = neckAxis(slipDeg), k = ENTRY_X / a.x;
    const base = project(scale(a, k), view);
    const t = rad(view === 'ap' ? 0 : view === 'lat' ? 90 : Number(view) || 0);
    const dl = Math.hypot(0.15 + 0.85 * Math.sin(t), Math.cos(t));
    const d = { u: (0.15 + 0.85 * Math.sin(t)) / dl, w: -Math.cos(t) / dl };   // down the shaft
    const n = { u: -d.w, w: d.u };                                             // across the shaft, lateral side on the AP
    const at = (i, j) => ({ u: base.u + d.u * i + n.u * j, w: base.w + d.w * i + n.w * j });
    const tilt = deg(Math.atan2(d.w, d.u));
    const shaft = [at(0, 12), at(90, 11), at(90, -11), at(0, -12)];
    const ap = view === 'ap';
    const gt = ap ? { c: at(-14, 9), rx: 11, ry: 7, tilt } : null;
    const lt = ap ? { c: at(14, -13), rx: 6, ry: 4, tilt } : null;
    const mid = ap ? 100 : deg(Math.atan2(-base.w, -base.u));
    const roof = { r: R + 3.5, from: mid - 85, to: mid + 85 };
    return { base, neckR: NECK_R, shaft, gt, lt, roof };
  }

  /** where the tip of a wire lies relative to the centre-centre wire, as seen on the AP (superior or inferior) and on the
   *  lateral (anterior or posterior): the distance across the view from the tip to the centre-centre wire's line, and the
   *  difference in tilt. Uses the same idealSettings() line the page draws. `set` holds the wire settings and depth. */
  function compareToIdeal(set, slipDeg) {
    const w = wire(set), id = wire(idealSettings(slipDeg));
    const tip = add(w.entry, scale(w.dir, set.depth));
    const one = (view) => {
      const k = view === 'ap' ? 'y' : 'z', key = view === 'ap' ? 'apDeg' : 'latDeg';
      const lineAt = id.entry[k] + ((tip.x - id.entry.x) * id.dir[k]) / id.dir.x;
      const mm = Math.round(tip[k] - lineAt) || 0, dg = Math.round(set[key] - idealSettings(slipDeg)[key]) || 0;   // || 0 turns -0 into 0
      const [pos, neg] = view === 'ap' ? ['superior', 'inferior'] : ['anterior', 'posterior'];
      const where = mm === 0 ? 'level with the centre-centre wire' : `${Math.abs(mm)} mm ${mm > 0 ? pos : neg} to the centre-centre wire`;
      const tiltTxt = dg === 0 ? 'at the same tilt' : `tilted ${Math.abs(dg)}° more ${dg > 0 ? pos : neg}ly`;
      return { mm, deg: dg, text: `On the ${view === 'ap' ? 'AP' : 'lateral'} your wire ends ${where}, ${tiltTxt}.` };
    };
    return { ap: one('ap'), lat: one('lat') };
  }

  // ---- Practice mechanics: tallies and wording for the Learn and Test modes. Teaching mechanics, not clinical rules. ----
  const AIM_KEYS = ['apY', 'apDeg', 'latZ', 'latDeg'];
  const PASS_DEPTH = 20;  // the depth slider's minimum: at or below this the wire is back at the neck base (withdrawn)
  const ARC_MAX = 175;    // the beam-angle slider's maximum (the arc runs 0 to 175 degrees in 5-degree steps)

  /** wire-pass tally at the start of an attempt: a wire already past the neck base counts as the first pass */
  function passStart(depth) { return { passes: depth > PASS_DEPTH ? 1 : 0, open: false, reaimed: false }; }
  /** next wire-pass tally after an event.
   *  { type: 'aim', depth }: an aim slider moved. With the wire past the neck base this means withdrawing and re-passing it,
   *    so it counts a new pass; further aim moves count with that same pass until the wire is moved or an image is taken.
   *    With the wire withdrawn it is free, but the next advance past the neck base counts as a new pass.
   *  { type: 'depth', from, to }: the wire moved. Advancing past the neck base counts the first pass, or a new pass after re-aiming.
   *  { type: 'image' }: an image was taken; the next re-aim counts as a new pass. */
  function passStep(st, ev) {
    const s = { passes: st.passes, open: st.open, reaimed: st.reaimed };
    if (!ev) return s;
    if (ev.type === 'aim') {
      if (ev.depth > PASS_DEPTH) { if (!s.open) { s.passes += 1; s.open = true; s.reaimed = false; } }
      else { s.open = false; s.reaimed = true; }
    } else if (ev.type === 'depth') {
      if (ev.from <= PASS_DEPTH && ev.to > PASS_DEPTH && (s.passes === 0 || s.reaimed)) { s.passes += 1; s.reaimed = false; }
      if (ev.from !== ev.to) s.open = false;
    } else if (ev.type === 'image') s.open = false;
    return s;
  }

  /** milliseconds as mm:ss (minutes keep counting past 59) */
  function formatTime(ms) {
    const t = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  }

  /** the placement criteria the page scores, in report order */
  const CRITERIA = [
    { key: 'ap', label: 'AP centre' },
    { key: 'lat', label: 'Lateral centre' },
    { key: 'tip', label: `Tip ${TOL.tipMin} to ${TOL.tipMax} mm short` },
    { key: 'joint', label: 'Joint not entered' },
  ];
  /** pass or fail of each placement criterion, from score(); `all` is true only when every one passes */
  function placementResult(sc) {
    const ok = !!(sc && sc.valid);
    const r = { ap: ok && !!sc.apCentre, lat: ok && !!sc.latCentre, tip: ok && !!sc.tipOk, joint: ok && !sc.penetrated };
    r.all = r.ap && r.lat && r.tip && r.joint;
    return r;
  }
  /** one row of the session history for a Test attempt */
  function attemptSummary({ cas, sc, images, passes, ms }) {
    return { seed: cas.seed, slip: cas.slip, grade: cas.grade, ...placementResult(sc),
      images: images | 0, passes: passes | 0, ms: Math.max(0, ms | 0), time: formatTime(ms) };
  }

  /** beam angles seen since the wire last moved: widen the span to include `rot` */
  function arcVisit(span, rot) { return span ? { lo: Math.min(span.lo, rot), hi: Math.max(span.hi, rot) } : { lo: rot, hi: rot }; }
  /** the Learn-mode step guide: five steps, each done when the page's existing scoring says so.
   *  Step 4 (screen through the arc) is done when the whole arc on this page (0 to 175 degrees) has been viewed since the wire
   *  last moved and the tip has not gone through the joint. Step 5 is done once Check placement shows every criterion passing. */
  function guideSteps(sc, { arc, checked } = {}) {
    const ok = !!(sc && sc.valid);
    const done = [ok && !!sc.apCentre, ok && !!sc.latCentre, ok && !!sc.tipOk,
      ok && !sc.penetrated && !!arc && arc.lo <= 0 && arc.hi >= ARC_MAX, !!checked && placementResult(sc).all];
    const current = done.indexOf(false);
    return { done, current: current < 0 ? done.length : current, count: done.filter(Boolean).length };
  }

  /** a number with its unit in words for screen readers: sayNumber(-15, 'mm') is 'minus 15 millimetres' */
  function sayNumber(n, unit) {
    const words = { mm: ['millimetre', 'millimetres'], deg: ['degree', 'degrees'] }[unit] || [unit, unit];
    const a = Math.abs(n);
    return (n < 0 ? 'minus ' : '') + a + ' ' + (a === 1 ? words[0] : words[1]);
  }
  /** a text description of one image of the wire (view 'ap', 'lat' or a beam angle in degrees), from the schematic geometry */
  function describeImage(w, depth, view) {
    const tip = add(w.entry, scale(w.dir, depth));
    const q = project(tip, view);
    const name = view === 'ap' ? 'AP image' : view === 'lat' ? 'Lateral image' : `Image at beam ${view}°`;
    const dirs = view === 'lat' ? ['anterior to', 'posterior to'] : ['above', 'below'];
    const off = Math.round(q.w), d = Math.hypot(q.u, q.w), edge = Math.round(Math.abs(R - d));
    const across = off === 0 ? 'on the head centre line' : `${Math.abs(off)} mm ${off > 0 ? dirs[0] : dirs[1]} the head centre line`;
    const within = edge === 0 ? 'on the head outline' : `${edge} mm ${d <= R ? 'inside' : 'outside'} the head outline`;
    const line = typeof view === 'number' ? '' : `; the wire line passes ${Math.round(viewOffset(w, view))} mm from the head centre`;
    return `${name}: tip ${across}, ${within}${line}.`;
  }

  const api = { SOURCES, R, PHYSIS, NECK_R, ENTRY_X, TOL, neckAxis, wire, idealSettings, viewOffset, score, looksInside, revealingAngles, project, physisRim, makeCase, rng, SLIP_MIN, SLIP_MAX, BANDS, femurOutline, compareToIdeal,
    AIM_KEYS, PASS_DEPTH, ARC_MAX, passStart, passStep, formatTime, CRITERIA, placementResult, attemptSummary, arcVisit, guideSteps, sayNumber, describeImage };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_PIN = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
