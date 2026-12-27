/* PARALLAX practice session: a private learning map held in memory only. Reloading the page forgets it.
   Missed concepts come back after at least two intervening cases, as a labelled repeat of the same case family
   in a different variant. Confidence, accuracy and drawing precision are kept apart. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./teach.js"));
  else { root.Parallax = root.Parallax || {}; root.Parallax.practice = factory(root.Parallax.teach); }
})(typeof self !== "undefined" ? self : this, function (T) {
  "use strict";
  const GAP = 2;          // intervening cases before a missed concept returns
  const MAX_REPEATS = 2;  // per case family
  const CONFIDENCE = ["guess", "fairly-sure", "certain"];

  function create(cases) {
    const fresh = cases.slice().sort((a, b) => a.order - b.order).map((c) => ({ caseId: c.id, variantId: c.variants[0].id, repeat: false }));
    const map = {};
    for (const c of cases) map[c.concept] = map[c.concept] || { concept: c.concept, attempts: 0, good: 0, firstGood: 0, confidence: { guess: 0, "fairly-sure": 0, certain: 0 }, confidentMisses: 0, precision: [], repeats: 0 };
    return { cases: Object.fromEntries(cases.map((c) => [c.id, c])), fresh, due: [], seen: {}, step: 0, log: [], map, current: null };
  }

  // the next item: a repeat that has waited long enough comes first, then the next fresh case
  function next(s) {
    const i = s.due.findIndex((d) => d.after <= s.step);
    let item = null;
    if (i >= 0) item = s.due.splice(i, 1)[0].item;
    else if (s.fresh.length) item = s.fresh.shift();
    else if (s.due.length) item = s.due.shift().item; // nothing fresh left: bring the remaining repeats forward
    s.current = item;
    if (item) (s.seen[item.caseId] = s.seen[item.caseId] || []).push(item.variantId);
    return item;
  }

  function unseenVariant(s, c) {
    const used = s.seen[c.id] || [];
    return (c.variants.find((v) => !used.includes(v.id)) || c.variants[(used.length) % c.variants.length]).id;
  }

  // record one finished item: first answer (at the start view), final answer (after the learner's chosen view),
  // confidence for each, and the drawing error if the learner measured
  function record(s, result) {
    const item = s.current, c = s.cases[item.caseId], m = s.map[c.concept];
    if (!CONFIDENCE.includes(result.firstConfidence) || !CONFIDENCE.includes(result.finalConfidence)) throw new Error("confidence missing");
    m.attempts++;
    m.confidence[result.finalConfidence]++;
    // accuracy is the final answer; the first answer is judged on what the start view could support
    const good = result.final.good;
    if (good) m.good++;
    if (result.first.good) m.firstGood++;
    const missed = !good || (!result.first.good && result.firstConfidence !== "guess");
    if (!result.final.good && result.finalConfidence === "certain") m.confidentMisses++;
    if (typeof result.drawError === "number") m.precision.push(result.drawError);
    s.log.push({ missed, step: s.step, caseId: item.caseId, variantId: item.variantId, repeat: item.repeat, firstVerdict: result.first.verdict, finalVerdict: result.final.verdict, firstConfidence: result.firstConfidence, finalConfidence: result.finalConfidence, drawError: result.drawError ?? null });
    s.step++;
    const repeatsSoFar = s.log.filter((l) => l.caseId === item.caseId && l.repeat).length;
    if (missed && repeatsSoFar < MAX_REPEATS) {
      s.due.push({ after: s.step + GAP, item: { caseId: c.id, variantId: unseenVariant(s, c), repeat: true, of: item.variantId } });
      m.repeats++;
    }
    s.current = null;
    return { good, missed, queued: missed && repeatsSoFar < MAX_REPEATS };
  }

  const freshNumber = (s) => s.log.filter((l) => !l.repeat).length + 1;
  const done = (s) => !s.current && !s.fresh.length && !s.due.length;

  function summary(s) {
    return Object.values(s.map).map((m) => ({
      concept: m.concept,
      attempts: m.attempts,
      accuracy: m.attempts ? m.good / m.attempts : null,
      firstView: m.attempts ? m.firstGood / m.attempts : null,
      confidence: m.confidence,
      confidentMisses: m.confidentMisses,
      precision: m.precision.length ? m.precision.reduce((a, b) => a + b, 0) / m.precision.length : null,
      repeats: m.repeats,
    }));
  }

  return { GAP, MAX_REPEATS, CONFIDENCE, create, next, record, done, summary, freshNumber };
});
