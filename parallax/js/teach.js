/* PARALLAX teaching core: the case format, answer keys and feedback, all derived from the engine's transforms.
   Pure functions; no DOM, no storage, no network. Browser: window.Parallax.teach. Node: require. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./engine.js"));
  else { root.Parallax = root.Parallax || {}; root.Parallax.teach = factory(root.Parallax.engine); }
})(typeof self !== "undefined" ? self : this, function (E) {
  "use strict";
  const FORMAT = "parallax-case/1";
  const KINDS = ["toward", "sideways", "shorter", "bent-toward", "difference"];
  const STATES = ["draft", "geometry-checked", "clinical-review-needed", "approved"];
  const PUBLISHABLE = ["geometry-checked", "approved"];
  const TOL = 0.05; // u: smaller displacements count as no movement
  const SMALL = { w: 110, h: 182 };

  // ---- case records ----------------------------------------------------------------------------------------------
  function resolve(c, variantId) {
    const v = (variantId && c.variants.find((x) => x.id === variantId)) || c.variants[0];
    return { case: c, variant: v, A: E.pose(v.A), B: E.pose(v.B) };
  }
  const restLm = E.landmarks({});
  const moved = (p, name, axis) => E.landmarks(p)[name][axis] - restLm[name][axis];

  // what is true about the pair, from the transforms
  function truth(r) {
    const k = r.case.question.kind;
    const pick = (fa, fb) => (fa && fb ? "both" : fa ? "A" : fb ? "B" : "neither");
    if (k === "toward") return pick(moved(r.A, "lower centre", 2) > TOL, moved(r.B, "lower centre", 2) > TOL);
    if (k === "sideways") return pick(moved(r.A, "lower centre", 0) > TOL, moved(r.B, "lower centre", 0) > TOL);
    if (k === "shorter") return pick(moved(r.A, "lower block centre", 1) > TOL, moved(r.B, "lower block centre", 1) > TOL);
    if (k === "bent-toward") return pick(moved(r.A, "lower far end", 2) > TOL, moved(r.B, "lower far end", 2) > TOL);
    if (k === "difference") {
      const diff = E.POSE_KEYS.filter((key) => Math.abs(r.A[key] - r.B[key]) > 1e-9);
      return diff.length === 0 ? "none" : diff.length === 1 ? diff[0] : "several";
    }
    throw new Error("unknown question kind " + k);
  }

  // Probe poses for each hypothesis a question allows. A view can decide the question only if every pair of
  // hypotheses renders differently at that view; otherwise "I can't tell from this view" is the warranted answer.
  const PROBE = { depth: 0.3, lateral: 0.3, shorten: 0.3, bend: 15, turn: 45 };
  function hypotheses(c) {
    const k = c.question.kind;
    if (k === "toward") return [{}, { depth: PROBE.depth }];
    if (k === "sideways") return [{}, { lateral: PROBE.lateral }];
    if (k === "shorter") return [{}, { shorten: PROBE.shorten }];
    if (k === "bent-toward") return [{ bend: -PROBE.bend }, { bend: PROBE.bend }];
    return c.question.choices.filter((ch) => ch.id !== "cant").map((ch) => (ch.id === "none" ? {} : { [ch.id]: PROBE[ch.id] }));
  }
  const cache = new Map();
  function decides(c, view) {
    const key = c.id + "@" + c.revision + "@" + view;
    if (cache.has(key)) return cache.get(key);
    const H = hypotheses(c);
    let ok = true;
    for (let i = 0; i < H.length && ok; i++) for (let j = i + 1; j < H.length && ok; j++) if (E.sameImage(H[i], H[j], view, SMALL)) ok = false;
    cache.set(key, ok);
    return ok;
  }

  // verdict on one answer at one view
  function judge(r, answer, view) {
    const t = truth(r), canDecide = decides(r.case, view), identical = E.sameImage(r.A, r.B, view, SMALL);
    let verdict;
    if (!canDecide) verdict = answer === "cant" ? "warranted-uncertainty" : "unsupported-guess";
    else if (answer === "cant") verdict = "unwarranted-uncertainty";
    else verdict = answer === t ? "correct" : "wrong";
    const good = verdict === "correct" || verdict === "warranted-uncertainty";
    return { verdict, good, truth: t, identical, canDecide, matchedTruth: answer === t, text: r.case.branches[verdict] };
  }

  // the size of the change: the largest pose value that differs between A and B, with its unit
  function change(r) {
    let best = { key: null, value: 0 };
    for (const k of E.POSE_KEYS) { const d = r.B[k] - r.A[k]; if (Math.abs(d) > Math.abs(best.value)) best = { key: k, value: d }; }
    return best;
  }
  // the largest on-screen landmark difference between A and B at one view
  function screenShift(r, view) {
    let m = 0;
    for (const name of Object.keys(E.MODEL.landmarks.lower)) { const s = E.landmarkShift(r.A, r.B, name, view); m = Math.max(m, Math.hypot(s.dx, s.dy)); }
    return m;
  }
  const NONE_LOST = "A and B are the same model in the same pose, so their images match at every angle. In a single view that looks exactly like a hidden change; only a view that turns the hidden direction across the screen can tell the two apart.";
  const fmt = (x, n = 2) => (Math.abs(x) < 0.005 && n === 2 ? "0.00" : x.toFixed(n));
  function explain(r, view) {
    const ch = change(r), shift = screenShift(r, view);
    if (!ch.key) return { lost: NONE_LOST, found: `At ${Math.round(view)}° the largest landmark difference between A and B is ${fmt(shift)} u: nothing moved.`, shift, change: ch };
    const fill = (s) => s.replace(/\{d\}/g, fmt(Math.abs(ch.value), E.VARIABLES[ch.key || "depth"].unit === "°" ? 0 : 2))
      .replace(/\{theta\}/g, String(Math.round(view))).replace(/\{shift\}/g, fmt(shift));
    return { lost: fill(r.case.explain.lost), found: fill(r.case.explain.found), shift, change: ch };
  }

  // ranking of the offered next views by how far the pair separates on screen
  function rankViews(r, views) {
    const list = (views || r.case.next_views).map((v) => ({ view: v, shift: screenShift(r, v) }));
    const best = list.reduce((a, b) => (b.shift > a.shift + 1e-9 ? b : a), list[0]);
    return { list, best: best.shift > 1e-9 ? best.view : null };
  }

  // the "changed" model: whichever differs from the rest pose (B when both or neither)
  function changedSide(r) {
    const off = (p) => E.POSE_KEYS.some((k) => Math.abs(p[k]) > 1e-9);
    return off(r.A) && !off(r.B) ? "A" : "B";
  }
  function measureTruth(r, view) {
    const m = r.case.measure, side = m.model === "changed" ? changedSide(r) : m.model;
    const L = E.landmarks(r[side]), a = E.project(L[m.from], view), b = E.project(L[m.to], view);
    const line = E.measureLine(a, b);
    const value = m.kind === "dx" ? Math.abs(line.dx) : m.kind === "dy" ? Math.abs(line.dy) : line.fromVertical;
    return { side, from: a, to: b, value, unit: m.kind === "angle" ? "°" : "u" };
  }
  function measureFromLine(kind, p1, p2) {
    const l = E.measureLine(p1, p2);
    return kind === "dx" ? Math.abs(l.dx) : kind === "dy" ? Math.abs(l.dy) : l.fromVertical;
  }

  // ---- validation -------------------------------------------------------------------------------------------------
  const ANSWER_CHOICES = ["A", "B", "neither", "cant"];
  function validate(c) {
    const errs = [], need = (cond, msg) => { if (!cond) errs.push(msg); };
    need(c && c.format === FORMAT, "format must be " + FORMAT);
    if (!c || c.format !== FORMAT) return errs;
    need(/^[a-z0-9-]+$/.test(c.id || ""), "id: lower-case letters, digits and hyphens");
    need(Number.isInteger(c.revision) && c.revision >= 1, "revision: whole number from 1");
    for (const f of ["title", "concept"]) need(typeof c[f] === "string" && c[f].length > 0, f + " required");
    need(c.model && c.model.id === E.MODEL.id && c.model.version === E.MODEL.version, "model must be " + E.MODEL.id + " " + E.MODEL.version);
    need(c.start && E.VARIABLES.theta.min <= c.start.view && c.start.view <= E.VARIABLES.theta.max, "start.view in range");
    need(c.start && ["projection", "surface"].includes(c.start.mode), "start.mode projection or surface");
    const q = c.question || {};
    need(KINDS.includes(q.kind), "question.kind one of " + KINDS.join(", "));
    need(typeof q.text === "string" && q.text.length > 0, "question.text required");
    need(Array.isArray(q.choices) && q.choices.some((x) => x.id === "cant"), "choices must include cant (uncertainty is always allowed)");
    const ids = (q.choices || []).map((x) => x.id);
    if (q.kind !== "difference") need(ANSWER_CHOICES.every((x) => ids.includes(x)), "choices must be A, B, neither, cant");
    else need(ids.every((x) => x === "none" || x === "cant" || E.POSE_KEYS.includes(x)), "difference choices: pose variables, none, cant");
    need(Array.isArray(c.variants) && c.variants.length >= 2, "at least two variants (repeats)");
    const vids = new Set();
    for (const v of c.variants || []) {
      need(!vids.has(v.id), "variant ids unique: " + v.id); vids.add(v.id);
      for (const side of ["A", "B"]) {
        const p = v[side] || {};
        need(Object.keys(p).every((k) => E.POSE_KEYS.includes(k)), `variant ${v.id} ${side}: unknown variable`);
        need(E.valid(p), `variant ${v.id} ${side}: out of range, touching or clipped`);
      }
      if (KINDS.includes(q.kind)) {
        const t = truth(resolve(c, v.id));
        need(ids.includes(t), `variant ${v.id}: answer "${t}" is not one of the choices`);
        need(!(q.kind !== "difference" && t === "both"), `variant ${v.id}: both segments changed`);
      }
    }
    need(c.variants && c.variants.some((v) => truth(resolve(c, v.id)) !== truth(resolve(c, c.variants[0].id))) || q.kind === "difference" || c.concept === "control", "variants should include a different answer (reversed or removed)");
    need(Array.isArray(c.next_views) && c.next_views.length >= 2 && c.next_views.every((x) => x >= -90 && x <= 90 && x !== c.start.view), "next_views: two or more angles, not the start view");
    const j = c.judgement || {};
    need(Array.isArray(j.choices) && j.choices.filter((x) => x.changes).length === 1, "judgement: exactly one choice changes the judgement");
    const m = c.measure || {};
    need(["dx", "dy", "angle"].includes(m.kind), "measure.kind dx, dy or angle");
    need(m.from in E.landmarks({}) && m.to in E.landmarks({}), "measure landmarks must exist");
    need(["A", "B", "changed"].includes(m.model), "measure.model A, B or changed");
    need(c.explain && typeof c.explain.lost === "string" && typeof c.explain.found === "string", "explain.lost and explain.found");
    for (const b of ["warranted-uncertainty", "unsupported-guess", "unwarranted-uncertainty", "correct", "wrong"]) need(c.branches && typeof c.branches[b] === "string", "branch text: " + b);
    need(c.prompts && typeof c.prompts.student === "string" && typeof c.prompts.resident === "string" && Array.isArray(c.prompts.examiner) && c.prompts.examiner.length === 3, "prompts: student, resident, three examiner prompts");
    need(Array.isArray(c.discussion) && c.discussion.length >= 1, "discussion notes required");
    need(c.evidence && Array.isArray(c.evidence.citations), "evidence.citations list (may be empty)");
    need(c.rights && c.rights.patient_data === "none", "rights.patient_data must be none");
    const rv = c.review || {};
    need(STATES.includes(rv.state), "review.state one of " + STATES.join(", "));
    if (rv.clinical_content) need(rv.state === "approved" || rv.state === "clinical-review-needed" || rv.state === "draft", "clinical content cannot be geometry-checked only");
    if (rv.state === "approved") need(typeof rv.approved_hash === "string" && rv.approved_hash.length === 64, "approved records carry the hash of the exact reviewed revision");
    // free text from learners is never collected: no choice may ask for typing
    need(!JSON.stringify(c).match(/"type"\s*:\s*"text"/), "no free-text inputs");
    return errs;
  }

  return { FORMAT, KINDS, STATES, PUBLISHABLE, TOL, resolve, truth, hypotheses, decides, judge, change, screenShift, explain, rankViews, changedSide, measureTruth, measureFromLine, validate };
});
