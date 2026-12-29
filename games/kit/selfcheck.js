// The one-minute self-check: the game plays itself while this counts frames, errors and missing files. Nothing is sent.
let errors = 0, missing = 0, listening = false;
export function listen() {
  if (listening) return; listening = true;
  addEventListener('error', (e) => { if (e.target && e.target !== window) missing++; else errors++; }, true);
  addEventListener('unhandledrejection', () => { errors++; });
  const plain = console.error; console.error = (...a) => { errors++; plain.apply(console, a); };
}
export function makeCheck(seconds = 60) {
  const frames = []; let time = 0;
  return {
    /** true once the minute is up. The first second is left out, while the picture settles. */
    frame(dt) { time += dt; if (time > 1) frames.push(dt); return time >= seconds + 1; },
    left: () => Math.max(0, Math.ceil(seconds + 1 - time)),
    result(info, phone) { return report(frames, info, phone); },
  };
}
export function report(frames, info, phone) {
  const sorted = [...frames].sort((a, b) => a - b), at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const middle = Math.round(1 / (at(0.5) || 1)), slow = Math.round(1 / (at(0.99) || 1)), longest = Math.round(1000 * (sorted.at(-1) ?? 0)), want = phone ? 45 : 58;
  const gone = typeof performance === 'undefined' ? 0 : performance.getEntriesByType('resource').filter((r) => r.responseStatus >= 400).length + missing;
  const wide = typeof document !== 'undefined' && document.scrollingElement.scrollWidth > innerWidth;
  const rows = [
    ['Frame rate, middle value', `${middle} a second`, middle >= want, `${want} or more`], ['Frame rate, slowest 1%', `${slow} a second`, null, ''], ['Longest pause', `${longest} ms`, longest <= 100, '100 ms or less'],
    ['Script errors', String(errors), errors === 0, '0'], ['Missing files', String(gone), gone === 0, '0'], ['Sideways scroll', wide ? 'yes' : 'none', !wide, 'none'],
  ];
  return { pass: rows.every((r) => r[2] !== false), rows, notes: info };
}
