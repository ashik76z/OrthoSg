/* The statistics. One source of truth: every number and shape on the page comes from here. */
const Model = (() => {
  const MIN = 5, MAX = 100, REF = 64, SMALL = 12, TEAM = 10 /* zero-based: Team 11 */, TRUE_GAP = 0.5, SD = 1;
  // Distances are stored in whole centimetres, two base-36 characters each: 100 teams x (100 A + 100 B).
  const raw = typeof DATA === 'string' ? DATA : '';
  const cm = (team, fold, i) => { const k = 2 * (team * 200 + fold * 100 + i); return parseInt(raw.slice(k, k + 2), 36); };
  const teams = [];
  for (let t = 0; t < 100; t++) {
    const a = [], b = [];
    for (let i = 0; i < 100; i++) { a.push(cm(t, 0, i) / 100); b.push(cm(t, 1, i) / 100); }
    teams.push({ a, b });
  }
  const lg = z => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let x = z, y = z, t = z + 5.5; t -= (z + .5) * Math.log(t); let s = 1.000000000190015; for (const v of c) s += v / ++y; return -t + Math.log(2.5066282746310005 * s / x); };
  function betacf(a, b, x) { let c = 1, d = 1 - (a + b) * x / (a + 1); if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
    for (let m = 1; m < 300; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((a - 1 + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
      aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + 1 + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const e = d * c; h *= e; if (Math.abs(e - 1) < 1e-14) break; }
    return h; }
  const ibeta = (a, b, x) => { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lg(a + b) - lg(a) - lg(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; };
  const p2 = (t, df) => ibeta(df / 2, .5, df / (df + t * t));           // two-sided P
  const critCache = {};
  const crit = df => { if (critCache[df]) return critCache[df]; let lo = 0, hi = 50; for (let i = 0; i < 90; i++) { const m = (lo + hi) / 2; p2(m, df) > .05 ? lo = m : hi = m; } return critCache[df] = (lo + hi) / 2; };
  const phi = z => { const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + .5 * x);
    const e = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (.37409196 + t * (.09678418 + t * (-.18628806 + t * (.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-.82215223 + t * .17087277)))))))));
    return z >= 0 ? 1 - e / 2 : e / 2; };
  // Power of the two-sided, equal-variance t-test, by integrating over the pooled standard deviation.
  function power(n, gap = TRUE_GAP) { const df = 2 * n - 2, c = crit(df), dl = gap / SD * Math.sqrt(n / 2), K = 600, w = 8 / Math.sqrt(2 * df), a = Math.max(1e-6, 1 - w), b = 1 + w, h = (b - a) / K; let s = 0, m = 0;
    const L = Math.log(2) + df / 2 * Math.log(df / 2) - lg(df / 2);
    for (let i = 0; i <= K; i++) { const u = a + i * h, f = Math.exp(L + (df - 1) * Math.log(u) - df * u * u / 2) * (i === 0 || i === K ? 1 : i % 2 ? 4 : 2); s += f * (1 - phi(c * u - dl) + phi(-c * u - dl)); m += f; }
    return s / m; }
  const cache = {};
  function study(team, n) { const key = team * 1000 + n; if (cache[key]) return cache[key]; const { a, b } = teams[team]; let sa = 0, sb = 0; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
    const ma = sa / n, mb = sb / n; let q = 0; for (let i = 0; i < n; i++) q += (a[i] - ma) ** 2 + (b[i] - mb) ** 2;
    const df = 2 * n - 2, sp = Math.sqrt(q / df), se = sp * Math.sqrt(2 / n), gap = mb - ma, half = crit(df) * se, p = p2(gap / se, df);
    return cache[key] = { n, ma, mb, gap, lo: gap - half, hi: gap + half, p, sig: p < .05, found: p < .05 && gap > 0 }; }
  const hundredCache = {};
  function hundred(n) { if (hundredCache[n]) return hundredCache[n]; const all = teams.map((_, t) => study(t, n)), f = all.filter(s => s.found);
    return hundredCache[n] = { n, all, found: f.length, wrongWay: all.filter(s => s.gap < 0).length, meanFound: f.reduce((s, x) => s + x.gap, 0) / (f.length || 1), minFound: f.length ? Math.min(...f.map(x => x.gap)) : NaN, falseWay: all.filter(s => s.sig && s.gap < 0).length }; }
  const num = (v, d = 2) => { let s = Math.abs(v).toFixed(d); if (+s === 0 && v < 0) s = Math.abs(v).toFixed(d + 1); return (v < 0 && +s !== 0 ? '\u2212' : '') + s; };
  const pText = p => p < .001 ? '< 0.001' : p >= .1 ? '= ' + p.toFixed(2) : '= ' + (p.toFixed(3) === '0.050' ? p.toFixed(4) : p.toFixed(3));
  return { MIN, MAX, REF, SMALL, TEAM, TRUE_GAP, SD, teams, study, hundred, power, crit, p2, num, pText };
})();
if (typeof module !== 'undefined') module.exports = Model;
