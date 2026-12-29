// Best score, one number per game. Kept for this visit only, until the player ticks the box.
// Then it is stored in this browser under one name. Unticking deletes it. Nothing is sent anywhere.
const KEY = 'orthosg-games', visit = {};
const store = () => { try { return window.localStorage; } catch { return null; } };
const read = () => { try { const v = JSON.parse(store()?.getItem(KEY) ?? 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
export const saving = () => read() !== null;
export const best = (id) => { const kept = Number(read()?.[id]); return Math.max(visit[id] ?? 0, Number.isFinite(kept) ? kept : 0); };
/** note a finished score; true when it beats the best so far */
export function record(id, score) {
  const beaten = score > best(id);
  if (beaten) { visit[id] = score; if (saving()) setSaving(true); }
  return beaten;
}
export function setSaving(on) {
  try { if (on) store()?.setItem(KEY, JSON.stringify({ ...read(), ...Object.fromEntries(Object.keys(visit).map((k) => [k, best(k)])) })); else store()?.removeItem(KEY); } catch { /* storage is blocked: the score lasts for this visit */ }
}
