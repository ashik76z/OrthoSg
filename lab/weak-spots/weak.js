'use strict';
// OrthoSG "My weak spots": an opt-in, browser-only revision queue. It keeps activity ids and review dates only:
// no answers, no free text, no clinical values, nothing sent anywhere. DRAFT FOR REVIEW.
(function (root) {
  const KEY = 'osg-weak-v1', OPT = 'osg-weak-optin';
  const KINDS = ['viva', 'tool', 'drill', 'sim', 'finals'];
  const BOXES = [1, 2, 4, 8, 16]; // days until the next review in each Leitner box
  const MAX = 200;
  const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;

  const validRef = (r) => !!r && KINDS.includes(r.kind) && ID.test(r.id);
  const key = (r) => r.kind + ':' + r.id;
  function addDays(day, n) { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function today(now = new Date()) { return now.toISOString().slice(0, 10); }

  /** keep only well-formed entries; anything else is dropped, never repaired */
  function clean(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set(), out = [];
    for (const e of list) {
      if (!validRef(e) || !Number.isInteger(e.box) || e.box < 0 || e.box >= BOXES.length || !DAY.test(e.due || '') || seen.has(key(e))) continue;
      seen.add(key(e)); out.push({ kind: e.kind, id: e.id, box: e.box, due: e.due });
      if (out.length >= MAX) break;
    }
    return out;
  }
  /** flag something as a weak spot: due today in the first box (re-flagging resets it) */
  function flag(list, ref, day) {
    if (!validRef(ref) || !DAY.test(day)) return list;
    const rest = list.filter((e) => key(e) !== key(ref));
    return clean([{ kind: ref.kind, id: ref.id, box: 0, due: day }].concat(rest));
  }
  /** after a review: right moves up a box, wrong goes back to the first */
  function review(list, ref, right, day) {
    return list.map((e) => {
      if (key(e) !== key(ref)) return e;
      const box = right ? Math.min(e.box + 1, BOXES.length - 1) : 0;
      return { ...e, box, due: addDays(day, BOXES[box]) };
    });
  }
  const remove = (list, ref) => list.filter((e) => key(e) !== key(ref));
  const due = (list, day) => list.filter((e) => e.due <= day).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box));

  /** share format: w=viva:slug,drill:klein (ids only) */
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
  /** Markdown study plan from a catalogue (label lookup); unknown ids are listed by id */
  function toMarkdown(list, label, day) {
    const lines = ['# My weak spots (' + day + ')', '', 'Topics to revise, most urgent first. No answers or patient details are included.', ''];
    for (const e of due(list, '9999-12-31')) lines.push('- [' + e.kind + '] ' + (label(e) || e.id) + ' (next review ' + e.due + ')');
    return lines.join('\n') + '\n';
  }

  /** storage adapter: reads and writes only after the learner opts in; any failure leaves the page working */
  function store(ls) {
    const ok = () => { try { return ls.getItem(OPT) === '1'; } catch (e) { return false; } };
    return {
      optedIn: ok,
      optIn() { try { ls.setItem(OPT, '1'); } catch (e) { /* storage off */ } },
      load() { if (!ok()) return []; try { return clean(JSON.parse(ls.getItem(KEY) || '[]')); } catch (e) { return []; } },
      save(list) { if (!ok()) return false; try { ls.setItem(KEY, JSON.stringify(clean(list))); return true; } catch (e) { return false; } },
      forget() { try { ls.removeItem(KEY); ls.removeItem(OPT); } catch (e) { /* storage off */ } },
    };
  }

  const api = { KEY, OPT, KINDS, BOXES, MAX, validRef, clean, flag, review, remove, due, toParam, fromParam, toMarkdown, store, addDays, today };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_WEAK = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
