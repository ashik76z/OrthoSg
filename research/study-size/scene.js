/* True 3D projection on a 2D canvas: no library and no graphics card needed. Also runs in Node to make the printed figures. */
const Scene = (() => {
  const C = { bg: '#0B1628', floor: '#13233B', floor2: '#101E33', line: '#2C4362', text: '#E9EFF5', soft: '#A9BACB', teal: '#5AD6C8', tealDeep: '#2A9D92', paper: '#F7F4EC', coral: '#F6B79C', white: '#FFFFFF' };
  const SANS = '"IBM Plex Sans","Segoe UI",system-ui,-apple-system,sans-serif';
  const M = Model, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const VIEWS = { angled: { yaw: -9, pitch: 46 }, above: { yaw: 0, pitch: 89 }, low: { yaw: -5, pitch: 24 } };
  const VIEWS_TRAY = { angled: { yaw: -11, pitch: 22 }, above: { yaw: 0, pitch: 89 }, low: { yaw: -5, pitch: 17 } };
  // short, wide figures (phones) look along the floor from lower down, so it fills the width
  const viewsFor = (kind, W, H) => { const v = kind === 'tray' ? VIEWS_TRAY : VIEWS; return { angled: W < 520 || H < 330 ? v.low : v.angled, above: v.above }; };
  const FX0 = 2.7, FX1 = 9.5, LANE = 1.95, GAPY = .3;        // floor, metres
  const AX0 = -1.5, AX1 = 2.5;                              // difference axis, metres
  const frac = x => x - Math.floor(x);

  // ---- camera: fits a set of corner points into a rectangle
  function camera(view, corners, rect, dist) {
    const y = view.yaw * Math.PI / 180, p = view.pitch * Math.PI / 180, cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
    let c = [0, 0, 0]; corners.forEach(q => q.forEach((v, i) => c[i] += v / corners.length));
    const raw = q => { const X = q[0] - c[0], Y = q[1] - c[1], Z = q[2] - c[2], x1 = X * cy - Y * sy, y1 = X * sy + Y * cy, d = dist + y1 * cp - Z * sp; return [x1 / d, -(Z * cp + y1 * sp) / d, d]; };
    let a = 1e9, b = -1e9, e = 1e9, g = -1e9; corners.forEach(q => { const r = raw(q); a = Math.min(a, r[0]); b = Math.max(b, r[0]); e = Math.min(e, r[1]); g = Math.max(g, r[1]); });
    const f = Math.max(1, Math.min(rect.w / (b - a), rect.h / (g - e))), ox = rect.x + rect.w / 2 - f * (a + b) / 2, oy = rect.y + rect.h / 2 - f * (e + g) / 2;
    const P = q => { const r = raw(q); return [ox + f * r[0], oy + f * r[1], r[2]]; }; P.scale = q => f / raw(q)[2]; return P;
  }
  const poly = (g, pts, fill, stroke, lw) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } };
  const line = (g, a, b, col, lw, dash) => { g.setLineDash(dash || []); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = col; g.lineWidth = lw || 1; g.stroke(); g.setLineDash([]); };
  function text(g, s, x, y, col, size, align, weight, halo) { g.font = (weight || 400) + ' ' + size + 'px ' + SANS; g.textAlign = align || 'left'; g.textBaseline = 'middle'; if (halo) { g.lineJoin = 'round'; g.strokeStyle = C.bg; g.lineWidth = 4; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); }
  const mix = (h, k) => { const n = parseInt(h.slice(1), 16), f = v => Math.round(clamp(v * k, 0, 255)); return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')'; };

  // ---- paper planes. Nose tip is the measured point.  A: broad, square-nosed. B: slim dart.
  const SHAPES = { a: { L: .40, w: .21, nose: .055 }, b: { L: .50, w: .12, nose: 0 } };
  const LIGHT = (() => { const v = [-.45, -.5, .74], m = Math.hypot(...v); return v.map(x => x / m); })();
  function planeFaces(kind, x, y, z, yaw) {
    const s = SHAPES[kind], c = Math.cos(yaw), n = Math.sin(yaw), at = (u, v, w) => [x + u * c - v * n, y + u * n + v * c, z + w];
    const nl = at(0, s.nose, .05), nr = at(0, -s.nose, .05), tl = at(-s.L, s.w, .13), tr = at(-s.L, -s.w, .13), cl = at(-s.L, .016, .075), cr = at(-s.L, -.016, .075), nc = at(0, 0, .045), k = at(-s.L * .92, 0, 0), kn = at(-.05, 0, .02);
    return { wings: [[nc, nl, tl, cl], [nc, cr, tr, nr]], keel: [nc, kn, k, cr], shadow: [at(0, s.nose, 0), at(-s.L, s.w, 0), at(-s.L, -s.w, 0), at(0, -s.nose, 0)].map(q => [q[0] + .05, q[1] + .04, .002]) };
  }
  const normal = f => { const u = f[1].map((v, i) => v - f[0][i]), w = f[2].map((v, i) => v - f[0][i]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; let m = Math.hypot(...n); if (m < 1e-9) { const q = f[3].map((v, i) => v - f[0][i]); n = [w[1] * q[2] - w[2] * q[1], w[2] * q[0] - w[0] * q[2], w[0] * q[1] - w[1] * q[0]]; m = Math.hypot(...n) || 1; } n = n.map(v => v / m); return n[2] < 0 ? n.map(v => -v) : n; };
  const shade = f => { const n = normal(f), d = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]; return .62 + .42 * clamp(d, 0, 1); };
  const laneY = k => k === 'a' ? [LANE + GAPY, 2 * LANE + GAPY] : [0, LANE];
  const throws = ['a', 'b'].flatMap(k => M.teams[M.TEAM][k].map((x, i) => { const [y0, y1] = laneY(k); return { k, i, x, y: y0 + .17 + (y1 - y0 - .34) * frac((i + 1) * .6180339887 + (k === 'a' ? .13 : .61)), yaw: (frac((i + 1) * .7548776662 + (k === 'a' ? .4 : 0)) - .5) * 1.05 }; }));

  // ---- ruler shared by the study figure: the difference on a fixed scale
  function ruler(g, W, y, st, small) {
    const pad = small ? 18 : 34, X = v => pad + (v - AX0) / (AX1 - AX0) * (W - 2 * pad), fs = small ? 11 : 13;
    const s = st.stat, ref = M.study(M.TEAM, M.REF), two = st.showRef, r1 = y + (small ? 26 : 34), r2 = r1 + (small ? 19 : 25), ax = two ? r2 + (small ? 14 : 19) : r1 + (small ? 17 : 24);
    line(g, [X(0), y + (small ? 15 : 20)], [X(0), ax], C.white, 2); line(g, [X(.5), y + (small ? 15 : 20)], [X(.5), ax], C.coral, 1.5, [4, 3]);
    text(g, 'no difference', X(0) + 2, y + 7, C.text, fs, 'right', 600); text(g, small ? 'true gap 0.50 m' : 'true gap 0.50 m (we set it)', X(.5) - 2, y + 7, C.coral, fs, 'left', 600);
    const bar = (lo, hi, m, yy, solid, col, h) => { const a = X(lo), b = X(hi); line(g, [a, yy], [b, yy], col, solid ? h : 1.5, solid ? null : [5, 3]); line(g, [a, yy - h], [a, yy + h], col, 2); line(g, [b, yy - h], [b, yy + h], col, 2); g.beginPath(); g.arc(X(m), yy, small ? 4 : 5, 0, 7); g.fillStyle = solid ? C.white : C.bg; g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); };
    bar(st.lo, st.hi, st.gap, r1, s.found, s.found ? C.teal : C.text, small ? 5 : 6);
    text(g, String(s.n), X(st.hi) + 8, r1, s.found ? C.teal : C.text, fs, 'left', 700, true);
    if (two) { bar(ref.lo, ref.hi, ref.gap, r2, true, C.tealDeep, small ? 3 : 4); text(g, small ? '64' : st.refLabel, X(ref.hi) + 8, r2, C.soft, fs, 'left', 400, true); }
    line(g, [X(AX0), ax], [X(AX1), ax], C.line, 1.5);
    for (let v = -1; v <= 2; v++) { line(g, [X(v), ax], [X(v), ax + 5], C.soft, 1); text(g, M.num(v, 0), X(v), ax + (small ? 12 : 16), C.soft, fs, 'center'); }
    const tight = X(0) - pad < 262; text(g, small || tight ? 'B \u2212 A (m)' : 'Gap, Fold B minus Fold A (m)', pad - (small ? 10 : 0), y + 7, C.soft, small ? 10 : 12, 'left');
    return ax;
  }

  function drawFloor(g, W, H, st) {
    const small = W < 520 || H < 330, short = H < 260, rh = small ? (st.showRef ? 92 : 74) : (st.showRef ? 132 : 108), top = st.top;
    const lab = small ? 15 : 24, rect = { x: small ? 6 : 20, y: top + lab, w: W - (small ? 12 : 40), h: H - rh - top - lab - (small ? 27 : 58) }, D = 2 * LANE + GAPY, pole = st.view.pitch > 80 ? .05 : small ? .4 : .9;
    const P = camera(st.view, [[FX0, 0, 0], [FX1, 0, 0], [FX0, D, 0], [FX1, D, 0], [6.3, D * .75, 0], [6.3, D, pole]], rect, 15);
    // lanes and metre lines
    for (const k of ['a', 'b']) { const [y0, y1] = laneY(k); poly(g, [[FX0, y0, 0], [FX1, y0, 0], [FX1, y1, 0], [FX0, y1, 0]].map(P), k === 'a' ? C.floor2 : C.floor, C.line, 1); }
    for (let x = 4; x <= 9; x++) { for (const k of ['a', 'b']) { const [y0, y1] = laneY(k); line(g, P([x, y0, 0]), P([x, y1, 0]), C.line, 1); } const q = P([x, -.12, 0]); text(g, x + (small ? '' : ' m'), q[0], q[1] + (small ? 6 : 8), C.soft, small ? 10.5 : 12, 'center'); }
    // shadows, then planes from far to near
    const vis = throws.filter(t => st.w(t) > .01), items = vis.map(t => { const w = st.w(t); return { t, w, f: planeFaces(t.k, t.x, t.y, (1 - w) * 1.4, t.yaw), d: P([t.x, t.y, 0])[2] }; }).sort((a, b) => b.d - a.d);
    if (st.ghosts) for (const t of throws) if (t.i >= st.n && t.i < M.REF) { const f = planeFaces(t.k, t.x, t.y, 0, t.yaw); g.globalAlpha = .8; g.setLineDash([2.5, 2.5]); poly(g, [f.wings[0][1], f.wings[0][2], f.wings[1][2], f.wings[1][3]].map(P), null, C.soft, .9); g.setLineDash([]); g.globalAlpha = 1; }
    for (const o of items) { g.globalAlpha = .42 * o.w; poly(g, o.f.shadow.map(P), '#030914'); }
    for (const o of items) { g.globalAlpha = o.w; const base = o.t.k === 'a' ? C.paper : C.teal; poly(g, o.f.keel.map(P), mix(base, .5)); for (const f of o.f.wings) poly(g, f.map(P), mix(base, shade(f)), mix(base, .45), .5); }
    g.globalAlpha = 1;
    // average posts
    const fs = small ? 11.5 : 14;
    [['a', st.ma, C.paper, 'right', -1], ['b', st.mb, C.teal, 'left', 1]].forEach(([k, m, col, al, sgn]) => { const [y0, y1] = laneY(k), h = pole; line(g, P([m, y0, .01]), P([m, y1, .01]), C.bg, 5); line(g, P([m, y0, .01]), P([m, y1, .01]), col, 2.5); const b = P([m, k === 'a' ? y1 : y0 + LANE * .5, 0]), t = P([m, k === 'a' ? y1 : y0 + LANE * .5, h]); if (h > .1 && k === 'a') line(g, b, t, col, 2);
      const s = 'Fold ' + k.toUpperCase() + (small ? ' avg ' : ' average ') + M.num(k === 'a' ? st.stat.ma : st.stat.mb) + ' m';
      if (k === 'a') { const q = h > .1 ? t : P([m, y1, 0]); text(g, s, q[0], q[1] - fs * .8, col, fs, 'center', 700, true); }
      else { const q = P([m, 0, 0]), dy = small ? 13 : 30; line(g, q, [q[0], q[1] + dy], col, 2); text(g, s, q[0], q[1] + dy + fs * .75, col, fs, 'center', 700, true); } });
    ruler(g, W, H - rh, st, small);
  }

  const a0 = P => P([AX1, 0, 0])[0] - P([AX0, 0, 0])[0];     // drawn width of the tray, pixels
  // ---- tray of marbles: one marble per team
  const BIN = .1;
  function stack(n) { const h = M.hundred(n), fill = {}; return h.all.map((s, t) => { const b = Math.floor(s.gap / BIN + 1e-9), k = fill[b] = (fill[b] || 0) + 1; return { t, x: (b + .5) * BIN, z: (k - .5) * BIN, found: s.found, sig: s.sig }; }); }
  const HMAX = Math.max(...stack(M.REF).map(o => o.z + BIN));      // taller piles, at 66 throws and more, rise past the top of the fitted frame
  function marble(g, q, r, found, dim, ring) {
    g.beginPath(); g.arc(q[0], q[1], r, 0, 7);
    if (found) { g.fillStyle = dim ? C.tealDeep : C.teal; g.fill(); g.strokeStyle = dim ? '#0F4F52' : '#0E6F6A'; g.lineWidth = 1; g.stroke(); if (r > 2.5) { g.beginPath(); g.arc(q[0] - r * .3, q[1] - r * .34, r * .26, 0, 7); g.fillStyle = dim ? '#7FCBC2' : '#EafFFb'; g.fill(); } }
    else { g.fillStyle = C.bg; g.fill(); g.beginPath(); g.arc(q[0], q[1], r * .8, 0, 7); g.strokeStyle = dim ? '#7C8FA5' : C.text; g.lineWidth = Math.max(1.1, r * .26); g.stroke(); }
    if (ring) { g.beginPath(); g.arc(q[0], q[1], r + 3, 0, 7); g.strokeStyle = C.coral; g.lineWidth = 2; g.stroke(); }
  }
  function drawTray(g, W, H, st) {
    const small = W < 520 || H < 330, fs = small ? 11 : 13, above = st.view.pitch > 80, D = 1.5, hMax = above ? .1 : HMAX * (W < 520 || H < 330 ? .8 : 1);
    const rect = { x: small ? 10 : 26, y: st.top + (small ? 2 : 10), w: W - (small ? 20 : 52), h: H - st.top - (small ? 36 : 66) }, sq = small ? .8 : 1;
    const P = camera(st.view, [[AX0, -.35, 0], [AX1, -.35, 0], [AX0, D, 0], [AX1, D, 0], [AX0 + 1.9, D * .75, hMax], [AX1 - 1.6, D * .75, hMax]], rect, lerp(9, 120, clamp((st.view.pitch - 60) / 28, 0, 1) ** 3));      // looking straight down, flatten the perspective so piles do not lean
    const rows = [{ y: 1.1, name: '64 throws each (fixed)' }, { y: .1, name: st.n + ' throws each' }];
    poly(g, [[AX0, -.35, 0], [AX1, -.35, 0], [AX1, D, 0], [AX0, D, 0]].map(P), C.floor, C.line, 1);
    for (const r of rows) poly(g, [[AX0, r.y - .16, 0], [AX1, r.y - .16, 0], [AX1, r.y + .16, 0], [AX0, r.y + .16, 0]].map(P), C.floor2);
    for (let v = -1; v <= 2; v++) if (v) line(g, P([v, -.35, 0]), P([v, D, 0]), C.line, 1);
    line(g, P([0, -.35, 0]), P([0, D, 0]), C.white, 2.2); line(g, P([.5, -.35, 0]), P([.5, D, 0]), C.coral, 1.8, [5, 3]);
    const draw = (list, y, dim) => { const ps = list.map(m => ({ m, q: P([m.x, y, m.z * sq]) })); const r = Math.max(2, P.scale([.5, y, .5]) * BIN * .5); ps.sort((a, b) => a.m.z - b.m.z); ps.forEach(o => marble(g, o.q, r, o.m.found, dim, false)); return { ps, r }; };
    draw(stack(M.REF), rows[0].y, true);
    if (!above) { line(g, P([0, .55, 0]), P([0, .55, .5]), C.white, 1.5); }
    const f = draw(st.marbles, rows[1].y, false), ours = f.ps.find(o => o.m.t === M.TEAM); if (ours) marble(g, ours.q, f.r, ours.m.found, false, true);
    // labels
    for (let v = -1; v <= 2; v++) { const q = P([v, -.35, 0]); text(g, M.num(v, 0) + (v === 2 ? ' m' : ''), q[0], q[1] + (small ? 9 : 13), C.soft, fs, 'center'); }
    const z = P([0, -.35, 0]), tr = P([.5, -.35, 0]); const ly = small ? 23 : 40;
    text(g, 'no difference', z[0] + 4, z[1] + ly, C.text, fs, 'right', 600); text(g, 'true gap 0.50 m', tr[0] - 6, tr[1] + ly, C.coral, fs, 'left', 600);
    const tight = small || a0(P) < 560;
    const a = P([AX1 - .04, rows[1].y + .17, 0]), b = P([AX1 - .04, rows[0].y + .17, 0]); text(g, tight ? String(st.n) : rows[1].name, a[0], a[1] - fs * .75, C.text, fs, 'right', 700, true); text(g, tight ? '64' : rows[0].name, b[0], b[1] - fs * .75, C.soft, fs, 'right', 600, true);
  }

  function draw(g, W, H, st) { g.globalAlpha = 1; g.fillStyle = C.bg; g.fillRect(0, 0, W, H); (st.kind === 'tray' ? drawTray : drawFloor)(g, W, H, st); }
  // a complete, settled state for study size n
  function settled(kind, n, opt = {}) { const s = M.study(M.TEAM, n); return Object.assign({ kind, n, stat: s, ma: s.ma, mb: s.mb, gap: s.gap, lo: s.lo, hi: s.hi, w: t => t.i < n ? 1 : 0, ghosts: false, showRef: false, refLabel: '64 throws each', top: 8, view: viewsFor(kind, 900, 600).angled, marbles: stack(n) }, opt); }
  return { draw, settled, stack, throws, viewsFor, C, lerp, clamp, AX0, AX1, FX0, FX1 };
})();
if (typeof module !== 'undefined') module.exports = Scene;
