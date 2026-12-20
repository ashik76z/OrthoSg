'use strict';
// OrthoSG "My weak spots": an opt-in, browser-only revision queue. It keeps activity ids, memory estimates and
// review dates only: no answers, no free text, no clinical values, nothing sent anywhere. DRAFT FOR REVIEW.
//
// Scheduler: FSRS-4.5 with its published default parameters (open-spaced-repetition, "The Algorithm" wiki):
//   retrievability R(t,S) = (1 + FACTOR * t / S) ^ DECAY, DECAY = -0.5, FACTOR = 19/81
//   interval I(r,S) = S / FACTOR * (r ^ (1 / DECAY) - 1)   (equals S when r = 0.9)
// Grades: 1 forgot, 2 shaky, 3 got it, 4 easy. Reviews are whole days (no same-day learning steps).
(function (root) {
  const KEY = 'osg-weak-v2', OLD = 'osg-weak-v1', OPT = 'osg-weak-optin';
  const KINDS = ['viva', 'tool', 'drill', 'sim', 'finals'];
  const MAX = 200, MAX_DAYS = 400, MAX_INTERVAL = 365, MAX_WEEKS = 52;
  const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  const DECAY = -0.5, FACTOR = 19 / 81;
  const RETENTIONS = [0.85, 0.9, 0.95];
  const DEFAULTS = Object.freeze({ retention: 0.9, daily: 20, exam: '' });
  const GRADES = [null, 'Forgot', 'Shaky', 'Got it', 'Easy'];

  const validRef = (r) => !!r && KINDS.includes(r.kind) && ID.test(r.id);
  const key = (r) => r.kind + ':' + r.id;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const isDay = (s) => typeof s === 'string' && DAY.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
  function addDays(day, n) { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  /** the learner's own calendar day, not UTC */
  function today(now = new Date()) { const d = new Date(now.getTime() - now.getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 10); }

  // ---- memory model (FSRS-4.5) ----
  const R = (t, S) => Math.pow(1 + FACTOR * Math.max(0, t) / S, DECAY);
  const intervalFor = (S, r) => S / FACTOR * (Math.pow(r, 1 / DECAY) - 1);
  const D0 = (g) => clamp(W[4] - (g - 3) * W[5], 1, 10);
  const nextD = (D, g) => clamp(W[7] * D0(3) + (1 - W[7]) * (D - W[6] * (g - 3)), 1, 10);
  function nextS(D, S, r, g) {
    if (g === 1) return Math.min(S, W[11] * Math.pow(D, -W[12]) * (Math.pow(S + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
    const hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1;
    return S * (Math.exp(W[8]) * (11 - D) * Math.pow(S, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy + 1);
  }
  const round2 = (x) => Math.round(x * 100) / 100;

  /** days until the next review for a stability, capped so it lands before an exam date if one is set */
  function plan(S, g, day, settings) {
    const s = Object.assign({}, DEFAULTS, settings);
    // In the last 14 days before an exam the target rises to at least 95%, so reviews come closer together as the
    // exam nears (optimal gaps shrink as the test gets closer: Cepeda et al. 2008, doi:10.1111/j.1467-9280.2008.02209.x).
    const near = isDay(s.exam) && s.exam > day && daysBetween(day, s.exam) <= 14;
    let n = g === 1 ? 1 : Math.round(intervalFor(S, near ? Math.max(s.retention, 0.95) : s.retention));
    n = clamp(n, 1, MAX_INTERVAL);
    if (isDay(s.exam) && s.exam > day) n = Math.min(n, Math.max(1, daysBetween(day, s.exam) - 1));
    return n;
  }

  /** a new flag: due today, no memory estimate yet */
  const fresh = (ref, day) => ({ kind: ref.kind, id: ref.id, s: 0, d: 0, last: '', due: day, reps: 0, lapses: 0 });

  /** keep only well-formed entries; anything else is dropped, never repaired. Leitner (v1) entries are converted. */
  function clean(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set(), out = [];
    for (const e0 of list) {
      const e = fromV1(e0);
      if (!e || !validRef(e) || seen.has(key(e)) || !isDay(e.due)) continue;
      const reps = Number.isInteger(e.reps) && e.reps >= 0 && e.reps < 1e4 ? e.reps : -1;
      const lapses = Number.isInteger(e.lapses) && e.lapses >= 0 && e.lapses <= reps ? e.lapses : -1;
      if (reps < 0 || lapses < 0) continue;
      if (reps === 0) { seen.add(key(e)); out.push(fresh(e, e.due)); }
      else {
        if (!(typeof e.s === 'number' && e.s > 0 && e.s <= 36500) || !(typeof e.d === 'number' && e.d >= 1 && e.d <= 10) || !isDay(e.last) || e.last > e.due) continue;
        seen.add(key(e)); out.push({ kind: e.kind, id: e.id, s: round2(e.s), d: round2(e.d), last: e.last, due: e.due, reps, lapses });
      }
      if (out.length >= MAX) break;
    }
    return out;
  }
  /** v1 kept {kind, id, box 0-4, due}; box b meant a 1, 2, 4, 8 or 16 day interval */
  function fromV1(e) {
    if (!e || typeof e !== 'object' || !('box' in e) || 'reps' in e) return e;
    if (!Number.isInteger(e.box) || e.box < 0 || e.box > 4 || !isDay(e.due)) return null;
    if (e.box === 0) return { kind: e.kind, id: e.id, reps: 0, lapses: 0, due: e.due };
    const S = [1, 2, 4, 8, 16][e.box];
    return { kind: e.kind, id: e.id, s: S, d: 5, last: addDays(e.due, -S), due: e.due, reps: e.box, lapses: 0 };
  }

  /** flag something as a weak spot: due today, memory estimate reset */
  function flag(list, ref, day) {
    if (!validRef(ref) || !isDay(day)) return list;
    return clean([fresh(ref, day)].concat(list.filter((e) => key(e) !== key(ref))));
  }
  /** grade a review 1-4 and reschedule it */
  function review(list, ref, grade, day, settings) {
    const g = grade === true ? 3 : grade === false ? 1 : grade;
    if (![1, 2, 3, 4].includes(g) || !isDay(day)) return list;
    return list.map((e) => {
      if (key(e) !== key(ref)) return e;
      let S, D;
      if (!e.reps) { S = W[g - 1]; D = D0(g); }
      else { const r = R(daysBetween(e.last, day), e.s); D = nextD(e.d, g); S = nextS(e.d, e.s, r, g); }
      S = clamp(S, 0.1, 36500);
      return { kind: e.kind, id: e.id, s: round2(S), d: round2(D), last: day, due: addDays(day, plan(S, g, day, settings)), reps: e.reps + 1, lapses: e.lapses + (g === 1 && e.reps ? 1 : 0) };
    });
  }
  /** what each grade would do, for the button labels */
  function preview(e, day, settings) {
    const out = {};
    for (const g of [1, 2, 3, 4]) { const n = review([e], e, g, day, settings)[0]; out[g] = daysBetween(day, n.due); }
    return out;
  }
  const remove = (list, ref) => list.filter((e) => key(e) !== key(ref));

  /** chance of recalling it today (null for a new flag) */
  const recall = (e, day) => (e.reps ? R(daysBetween(e.last, day), e.s) : null);
  /** plain-language state: new, learning (under a week), steady (1-3 weeks), secure (3+ weeks) */
  function strength(e) { if (!e.reps) return 'new'; if (e.s < 7) return 'learning'; if (e.s < 21) return 'steady'; return 'secure'; }

  /** due today, weakest first: lowest chance of recall, then new flags, then by date */
  function due(list, day) {
    return list.filter((e) => e.due <= day).sort((a, b) => {
      const ra = recall(a, day), rb = recall(b, day);
      if (ra != null && rb != null && ra !== rb) return ra - rb;
      if ((ra == null) !== (rb == null)) return ra == null ? 1 : -1;
      return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
    });
  }
  /** the few items to work on first, among everything flagged and not already reviewed today */
  function focus(list, day, n = 3) {
    return list.filter((e) => e.reps && e.last !== day).map((e) => ({ e, r: recall(e, day) })).sort((a, b) => a.r - b.r).slice(0, n).map((x) => x.e);
  }
  /** how many reviews fall on each of the next n days (overdue counts today) */
  function forecast(list, day, n = 14) {
    const out = Array.from({ length: n }, (_, i) => ({ day: addDays(day, i), n: 0 }));
    for (const e of list) { const i = Math.max(0, daysBetween(day, e.due)); if (i < n) out[i].n++; }
    return out;
  }
  /** counts by state and the average chance of recall today across reviewed items */
  function summary(list, day) {
    const by = { new: 0, learning: 0, steady: 0, secure: 0 };
    let sum = 0, k = 0;
    for (const e of list) { by[strength(e)]++; const r = recall(e, day); if (r != null) { sum += r; k++; } }
    return { total: list.length, due: list.filter((e) => e.due <= day).length, by, recall: k ? sum / k : null };
  }
  /** items that would not be secure by the exam date */
  function examRisk(list, settings) {
    const s = Object.assign({}, DEFAULTS, settings);
    if (!isDay(s.exam)) return null;
    return list.filter((e) => !e.reps || R(Math.max(0, daysBetween(e.last, s.exam)), e.s) < s.retention).length;
  }

  // ---- habit: review days, kept as dates only ----
  function logDay(days, day) {
    if (!isDay(day)) return days;
    const set = new Set((Array.isArray(days) ? days : []).filter(isDay)); set.add(day);
    return [...set].sort().slice(-MAX_DAYS);
  }
  /** consecutive review days ending today (or yesterday, if today is not done yet). One missed day in any
   *  7 is forgiven as a rest day, so a single busy shift does not wipe out the run. */
  function streak(days, day) {
    const set = new Set(Array.isArray(days) ? days : []);
    let d = set.has(day) ? day : addDays(day, -1), n = 0, lastRest = null;
    if (!set.has(d)) return { days: 0, today: false, rest: false };
    for (let i = 0; i < MAX_DAYS; i++) {
      if (set.has(d)) n++;
      else if (lastRest == null || daysBetween(d, lastRest) >= 7) { if (!set.has(addDays(d, -1))) break; lastRest = d; }
      else break;
      d = addDays(d, -1);
    }
    return { days: n, today: set.has(day), rest: lastRest != null };
  }

  function cleanSettings(s) {
    const o = Object.assign({}, DEFAULTS);
    if (s && RETENTIONS.includes(s.retention)) o.retention = s.retention;
    if (s && Number.isInteger(s.daily) && s.daily >= 5 && s.daily <= 200) o.daily = s.daily;
    if (s && (s.exam === '' || isDay(s.exam))) o.exam = s.exam;
    return o;
  }
  /** weekly snapshots for the progress-over-time view: week start, typical hold in days (median stability), secure count, total */
  function cleanHist(h) {
    if (!Array.isArray(h)) return [];
    const seen = new Set(), out = [];
    for (const e of h) {
      if (!e || !isDay(e.w) || seen.has(e.w) || ![e.h, e.s, e.n].every((x) => Number.isInteger(x) && x >= 0) || e.h > 36500 || e.s > e.n || e.n > MAX) continue;
      seen.add(e.w); out.push({ w: e.w, h: e.h, s: e.s, n: e.n });
    }
    return out.sort((a, b) => (a.w < b.w ? -1 : 1)).slice(-MAX_WEEKS);
  }
  /** the whole saved state; anything unknown is dropped */
  function cleanState(x) {
    const empty = { items: [], days: [], settings: cleanSettings(), hist: [], backup: '' };
    if (Array.isArray(x)) return { ...empty, items: clean(x) };
    if (!x || typeof x !== 'object') return empty;
    return { items: clean(x.items), days: (Array.isArray(x.days) ? x.days.filter(isDay) : []).sort().slice(-MAX_DAYS), settings: cleanSettings(x.settings),
      hist: cleanHist(x.hist), backup: isDay(x.backup) ? x.backup : '' };
  }
  /** Monday of the week a day falls in */
  function weekStart(day) { const dow = (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7; return addDays(day, -dow); }
  /** record how long reviewed topics typically hold (median stability, days) and the secure count; one entry per week */
  function snapshot(state, day) {
    const st = state.items.filter((x) => x.reps).map((x) => x.s).sort((a, b) => a - b);
    if (!st.length) return state.hist || [];
    const mid = st.length % 2 ? st[(st.length - 1) / 2] : (st[st.length / 2 - 1] + st[st.length / 2]) / 2;
    const e = { w: weekStart(day), h: Math.round(mid), s: summary(state.items, day).by.secure, n: state.items.length };
    return cleanHist((state.hist || []).filter((h) => h.w !== e.w).concat(e));
  }
  /** strength by kind of activity */
  function byKind(list, day) {
    const out = {};
    for (const e of list) {
      const o = out[e.kind] || (out[e.kind] = { n: 0, secure: 0, sum: 0, k: 0 });
      o.n++; if (strength(e) === 'secure') o.secure++;
      const r = recall(e, day); if (r != null) { o.sum += r; o.k++; }
    }
    for (const k in out) { out[k].recall = out[k].k ? out[k].sum / out[k].k : null; delete out[k].sum; delete out[k].k; }
    return out;
  }
  /** review days in the 7 days ending today, against a goal of 5 */
  function week(days, day) { const set = new Set(days || []); let n = 0; for (let i = 0; i < 7; i++) if (set.has(addDays(day, -i))) n++; return { n, goal: 5 }; }
  /** suggest a backup once there is something worth keeping and none in the last 14 days */
  function backupDue(state, day) { return state.items.length >= 5 && (state.days || []).length >= 3 && (!state.backup || daysBetween(state.backup, day) >= 14); }
  /** a calendar file with a daily reminder at 20:00 local time; nothing about the learner is in it */
  function reminderIcs(day, url) {
    const d = day.replace(/-/g, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OrthoSG//Weak spots//EN', 'BEGIN:VEVENT', 'UID:weak-spots-' + d + '@orthosg.org', 'DTSTAMP:' + d + 'T000000Z',
      'DTSTART:' + d + 'T200000', 'DURATION:PT15M', 'RRULE:FREQ=DAILY', 'SUMMARY:Review my weak spots (OrthoSG)', 'DESCRIPTION:' + url, 'URL:' + url,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Review my weak spots', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
  }

  /** share format: w=viva:slug,drill:klein (ids only, no progress) */
  const toParam = (list) => list.map(key).join(',');
  function fromParam(s) {
    if (typeof s !== 'string' || s.length > 4000) return [];
    const out = [];
    for (const part of s.split(',')) {
      const i = part.indexOf(':'); if (i < 0) continue;
      const ref = { kind: part.slice(0, i), id: part.slice(i + 1) };
      if (validRef(ref) && !out.some((r) => key(r) === key(ref))) out.push(ref);
      if (out.length >= MAX) break;
    }
    return out;
  }
  /** backup file: the full schedule, to move it to another browser. Still ids, numbers and dates only. */
  const toBackup = (state, day) => JSON.stringify({ app: 'orthosg-weak-spots', v: 2, saved: day, ...cleanState(state) }, null, 1);
  function fromBackup(text) {
    if (typeof text !== 'string' || text.length > 200000) return null;
    let x; try { x = JSON.parse(text); } catch (e) { return null; }
    if (!x || x.app !== 'orthosg-weak-spots') return null;
    return cleanState(x);
  }
  /** merge a backup into the current state: for each topic, keep whichever copy was reviewed more recently */
  function merge(a, b) {
    const by = new Map(a.items.map((e) => [key(e), e]));
    for (const e of b.items) { const o = by.get(key(e)); if (!o || (e.last || '') > (o.last || '')) by.set(key(e), e); }
    return cleanState({ items: [...by.values()], days: a.days.concat(b.days), settings: a.settings, hist: (b.hist || []).filter((h) => !(a.hist || []).some((x) => x.w === h.w)).concat(a.hist || []), backup: a.backup });
  }

  /** Markdown study plan from a catalogue (label lookup); unknown ids are listed by id */
  function toMarkdown(list, label, day, settings) {
    const s = cleanSettings(settings);
    const lines = ['# My weak spots (' + day + ')', ''];
    if (s.exam) lines.push('Exam date: ' + s.exam, '');
    lines.push('Topics to revise, weakest first. No answers or patient details are included.', '');
    const order = due(list, '9999-12-31');
    for (const e of order) {
      const r = recall(e, day);
      lines.push('- [' + e.kind + '] ' + (label(e) || e.id) + ' (' + strength(e) + (r != null ? ', about ' + Math.round(r * 100) + '% recall today' : '') + ', next review ' + e.due + ')');
    }
    return lines.join('\n') + '\n';
  }

  /** storage adapter: reads and writes only after the learner opts in; any failure leaves the page working */
  function store(ls) {
    const ok = () => { try { return ls.getItem(OPT) === '1'; } catch (e) { return false; } };
    return {
      optedIn: ok,
      optIn() { try { ls.setItem(OPT, '1'); } catch (e) { /* storage off */ } },
      load() {
        if (!ok()) return cleanState(null);
        try {
          const v2 = ls.getItem(KEY);
          if (v2) return cleanState(JSON.parse(v2));
          const v1 = ls.getItem(OLD);
          return cleanState(v1 ? JSON.parse(v1) : null);
        } catch (e) { return cleanState(null); }
      },
      save(state) {
        if (!ok()) return false;
        try { ls.setItem(KEY, JSON.stringify(cleanState(state))); try { ls.removeItem(OLD); } catch (e) { /* keep going */ } return true; } catch (e) { return false; }
      },
      forget() { try { ls.removeItem(KEY); ls.removeItem(OLD); ls.removeItem(OPT); } catch (e) { /* storage off */ } },
    };
  }

  const api = { KEY, OLD, OPT, KINDS, MAX, W, GRADES, RETENTIONS, DEFAULTS, validRef, clean, cleanState, cleanSettings, flag, review, preview, remove, due, focus,
    forecast, summary, strength, recall, examRisk, logDay, streak, toParam, fromParam, toBackup, fromBackup, merge, toMarkdown, store, addDays, daysBetween, today, R, intervalFor,
    weekStart, snapshot, byKind, week, backupDue, reminderIcs };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_WEAK = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
