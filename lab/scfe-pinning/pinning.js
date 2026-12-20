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

  /** project a 3D point into a 2D view: 'ap' gives (x, y), 'lat' gives (x, z) */
  function project(p, view) { return view === 'ap' ? { u: p.x, w: p.y } : { u: p.x, w: p.z }; }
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
  /** a teaching case: slip angle 10 to 40 degrees, graded with the Southwick bands used in the calculators */
  function makeCase(seed) {
    const r = rng(seed);
    const slip = Math.round(10 + r() * 30);
    return { seed, slip, grade: slip < 30 ? 'mild' : slip <= 50 ? 'moderate' : 'severe' };
  }

  const api = { SOURCES, R, PHYSIS, NECK_R, ENTRY_X, TOL, neckAxis, wire, idealSettings, viewOffset, score, looksInside, revealingAngles, project, physisRim, makeCase, rng };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_PIN = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
