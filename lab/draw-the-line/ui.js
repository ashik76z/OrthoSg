'use strict';
// /lab/draw-the-line: renders the schematic drills and handles drawing, hints, worked demonstrations and the session tally.
// Nothing is sent. The tally lives in a variable and is gone when the tab closes, unless the learner ticks
// "Keep my progress on this device" (keep.js), which keeps it in this browser only.
// Two stacked SVGs: the figure (with the film look, drawn once per figure) below, and the lines, handles, hints and
// reference overlays above it, unfiltered, so dragging never repaints or regenerates the filtered figure.
(() => {
  const D = window.OSG_DRILLS;
  const host = document.getElementById('dl-stage');
  if (!D || !host) return;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);
  const svgEl = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const txt = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  const P = (p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  const f1 = (n) => n.toFixed(1);
  const quadD = ([p0, c, p2]) => `M ${f1(p0.x)} ${f1(p0.y)} Q ${f1(c.x)} ${f1(c.y)} ${f1(p2.x)} ${f1(p2.y)}`;
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- the figure layer: one shared set of gradients and filters, built once ----------
  const back = svgEl('svg', { viewBox: '0 0 400 400', class: 'dl-svg dl-back', focusable: 'false' }, host);
  const defs = svgEl('defs', {}, back);
  const grad = (id, stops, attrs = {}) => { const g = svgEl('radialGradient', { id, ...attrs }, defs); for (const [o, c] of stops) svgEl('stop', { offset: o, 'stop-color': c }, g); };
  grad('dl-g-bone', [[0, '#353d44'], [0.55, '#59636b'], [0.85, '#87929a'], [1, '#b3bdc4']], { cx: 0.5, cy: 0.5, r: 0.62 }); // denser towards the cortex
  grad('dl-g-epi', [[0, '#3a434a'], [0.7, '#66717a'], [1, '#a9b3ba']], { cx: 0.5, cy: 0.5, r: 0.6 });
  grad('dl-g-vig', [[0, '#171e26'], [1, '#06080b']], { cx: 0.5, cy: 0.45, r: 0.75 });
  const filter = (id, attrs, prims) => { const f = svgEl('filter', { id, 'color-interpolation-filters': 'sRGB', ...attrs }, defs); for (const [tag, a] of prims) svgEl(tag, a, f); };
  // trabecular grain: static fractal noise, greyed, clipped to bone, multiplied in, edges softened. Never animated.
  filter('dl-f-film', { x: '-3%', y: '-3%', width: '106%', height: '106%' }, [
    ['feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9 0.32', numOctaves: 2, seed: 11, stitchTiles: 'stitch', result: 'n' }],
    ['feColorMatrix', { in: 'n', type: 'matrix', values: '0.45 0 0 0 0.62  0.45 0 0 0 0.62  0.45 0 0 0 0.62  0 0 0 0 1', result: 'g' }],
    ['feComposite', { in: 'g', in2: 'SourceAlpha', operator: 'in', result: 'gc' }],
    ['feBlend', { in: 'SourceGraphic', in2: 'gc', mode: 'multiply', result: 'm' }],
    ['feGaussianBlur', { in: 'm', stdDeviation: 0.6 }]]);
  // soft-tissue haze: the bone outline grown and blurred into a faint glow
  filter('dl-f-haze', { x: '-30%', y: '-30%', width: '160%', height: '160%' }, [
    ['feMorphology', { in: 'SourceAlpha', operator: 'dilate', radius: 16, result: 'd' }],
    ['feGaussianBlur', { in: 'd', stdDeviation: 14, result: 'b' }],
    ['feFlood', { 'flood-color': '#a7b3bb', 'flood-opacity': 0.14 }],
    ['feComposite', { in2: 'b', operator: 'in' }]]);
  // burned-in marker: a little bloom around the letter
  filter('dl-f-burn', { x: '-20%', y: '-20%', width: '140%', height: '140%' }, [
    ['feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 1.1, result: 'bl' }],
    ['feMerge', {}]]);
  { const m = defs.lastChild.querySelector('feMerge'); svgEl('feMergeNode', { in: 'bl' }, m); svgEl('feMergeNode', { in: 'SourceGraphic' }, m); }
  // fills that point at the gradients live in an SVG style element, so url(#...) resolves in this document
  svgEl('style', {}, defs).textContent = '.dl-film .dl-bone{fill:url(#dl-g-bone);fill-opacity:1;stroke:#cfd7dc;stroke-width:2;stroke-opacity:.85}.dl-film .dl-epi{fill:url(#dl-g-epi)}';
  svgEl('rect', { class: 'dl-vig', x: 0, y: 0, width: 400, height: 400, fill: 'url(#dl-g-vig)' }, back);
  const scene = svgEl('g', { id: 'dl-scene' }, back);
  svgEl('use', { href: '#dl-bones', class: 'dl-haze', filter: 'url(#dl-f-haze)', 'aria-hidden': 'true' }, scene);
  const tex = svgEl('g', { class: 'dl-tex' }, scene);
  const bones = svgEl('g', { id: 'dl-bones' }, tex);
  const labels = svgEl('g', { class: 'dl-labels', 'aria-hidden': 'true' }, back); // never mirrored, so the words read

  // ---------- the drawing layer ----------
  const svg = svgEl('svg', { viewBox: '0 0 400 400', class: 'dl-svg dl-top', role: 'img', 'aria-labelledby': 'dl-svg-t' }, host);
  const title = svgEl('title', { id: 'dl-svg-t' }, svg);
  const glowG = svgEl('g', { class: 'dl-glowg', 'aria-hidden': 'true' }, svg);
  const overlay = svgEl('g', { class: 'dl-ref' }, svg);
  const ink = svgEl('g', { class: 'dl-ink' }, svg);
  const out = $('dl-out'), prompt = $('dl-prompt'), answers = $('dl-answers');
  const btnCheck = $('dl-check'), btnNext = $('dl-next'), btnHint = $('dl-hint'), btnShow = $('dl-show');
  const loupe = $('dl-loupe'), note = $('dl-note'), score = $('dl-score'), tallyBody = $('dl-tally-body');

  const NAMES = { klein: 'Klein\u2019s line', ahl: 'Anterior humeral line', cobb: 'Cobb angle', baumann: 'Baumann\u2019s angle', shenton: 'Shenton\u2019s line', critoe: 'CRITOE order' };
  const NEED_LINES = { klein: 1, ahl: 1, cobb: 2, baumann: 2, shenton: 0, critoe: 0 };
  let drill = 'klein', seed = 1, level = 'standard', sc = null, bsc = null, lines = [], arc = null, tapOrder = [], state = 'draw', film = true;
  // opt-in: the tally can be kept on this device (window.OSGKeep, off by default); only known drills and plain counts are read back
  const KEEP = window.OSGKeep;
  const FIELDS = ['attempts', 'passes', 'hinted', 'shown', 'streak', 'best', 'errSum', 'errN'];
  function keptTally() {
    const t = KEEP ? KEEP.load('drills-tally') : null, out = D.newTally();
    if (!t || typeof t !== 'object') return out;
    for (const k of Object.keys(NAMES)) {
      const r = t[k]; if (!r || typeof r !== 'object') continue;
      const row = {}; let ok = true;
      for (const f of FIELDS) { const n = Number(r[f]); if (!Number.isFinite(n) || n < 0) { ok = false; break; } row[f] = n; }
      if (ok) out[k] = row;
    }
    return out;
  }
  const keepTally = () => { if (KEEP) KEEP.save('drills-tally', tally); };
  let mode = 'scored', hintTier = 0, timers = [], tally = keptTally();
  let vbEls = [], centreEls = {};
  const tol = () => D.tolFor(level);
  const tolNow = () => D.scaledTol(tol(), sc && sc.variant ? sc.variant.scale : 1); // unit limits scale with a Varied figure

  // ---------- handles: draggable by pointer or keyboard ----------
  function makeHandle(obj, key, label, onMove) {
    const hc = svgEl('circle', { r: 13, class: 'dl-h-case' }, ink); // dark ring keeps the handle visible on pale bone
    const h = svgEl('circle', { r: 11, class: 'dl-h', tabindex: 0, role: 'slider', 'aria-label': `${label}. Arrow keys move it; hold Shift for larger steps.`, 'aria-valuetext': '' }, ink);
    const sync = () => { h.setAttribute('cx', obj[key].x); h.setAttribute('cy', obj[key].y); hc.setAttribute('cx', obj[key].x); hc.setAttribute('cy', obj[key].y); h.setAttribute('aria-valuetext', `x ${Math.round(obj[key].x)}, y ${Math.round(obj[key].y)}`); onMove(); };
    h.addEventListener('pointerdown', (e) => { if (state !== 'draw') return; h.setPointerCapture(e.pointerId); h.dataset.drag = '1'; h.dataset.touch = e.pointerType === 'touch' ? '1' : ''; });
    h.addEventListener('pointermove', (e) => { if (!h.dataset.drag) return; obj[key] = clamp(toSvg(e)); sync(); showLoupe(e, obj[key], h.dataset.touch); });
    const end = () => { delete h.dataset.drag; hideLoupe(); };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    h.addEventListener('keydown', (e) => {
      if (state !== 'draw') return;
      const step = e.shiftKey ? 5 : 1, m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!m) return; e.preventDefault(); obj[key] = clamp({ x: obj[key].x + m[0], y: obj[key].y + m[1] }); sync();
    });
    return sync;
  }
  function makeLine(a, b, idx) {
    const line = { a: { ...a }, b: { ...b } };
    const segs = [svgEl('line', { class: 'dl-case' }, ink), svgEl('line', { class: 'dl-seg' }, ink)];
    const draw = () => { for (const seg of segs) { seg.setAttribute('x1', line.a.x); seg.setAttribute('y1', line.a.y); seg.setAttribute('x2', line.b.x); seg.setAttribute('y2', line.b.y); } };
    makeHandle(line, 'a', `Start point, line ${idx + 1}`, draw)(); makeHandle(line, 'b', `End point, line ${idx + 1}`, draw)();
    return line;
  }
  // Shenton: three handles on a quadratic arc; the middle handle sits on the curve
  function makeArc() {
    const a = { p0: { x: 60, y: 340 }, m: { x: 120, y: 320 }, p2: { x: 180, y: 340 } };
    const paths = [svgEl('path', { class: 'dl-case dl-seg-arc' }, ink), svgEl('path', { class: 'dl-seg dl-seg-arc' }, ink)];
    const draw = () => { const d = quadD([a.p0, D.controlThrough(a.p0, a.m, a.p2), a.p2]); for (const path of paths) path.setAttribute('d', d); };
    makeHandle(a, 'p0', 'Arc start', draw)(); makeHandle(a, 'm', 'Arc middle, on the curve', draw)(); makeHandle(a, 'p2', 'Arc end', draw)();
    return a;
  }
  const clamp = (p) => ({ x: Math.max(4, Math.min(396, p.x)), y: Math.max(4, Math.min(396, p.y)) });
  function toSvg(e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y }; }

  // 2x loupe, 40 px above the fingertip, for touch drags only
  function showLoupe(e, p, touch) {
    if (!touch || !loupe) return;
    const r = host.getBoundingClientRect();
    loupe.hidden = false;
    loupe.style.left = `${e.clientX - r.left - 50}px`; loupe.style.top = `${e.clientY - r.top - 140}px`;
    loupe.querySelector('svg').setAttribute('viewBox', `${p.x - 25} ${p.y - 25} 50 50`);
  }
  function hideLoupe() { if (loupe) loupe.hidden = true; }
  // the loupe shows the figure without its filters (cheap to redraw every move) under the same transform, plus the ink
  let loupeG = null;
  if (loupe) { const ls = svgEl('svg', { viewBox: '0 0 50 50', 'aria-hidden': 'true' }, loupe); loupeG = svgEl('g', {}, ls); svgEl('use', { href: '#dl-bones' }, loupeG); svgEl('use', { href: '#dl-inkref' }, ls); }
  ink.id = 'dl-inkref';

  // ---------- figures (original schematics, not radiographs) ----------
  const fig = {
    klein() {
      const [a, b] = bsc.ref, e = bsc.epiphysis, u = { x: (b.x - a.x) / 170, y: (b.y - a.y) / 170 }, n = { x: -u.y, y: u.x };
      svgEl('path', { class: 'dl-soft', d: `M ${e.c.x - 70} ${e.c.y - 75} A 78 78 0 0 1 ${e.c.x + 62} ${e.c.y - 40}` }, bones); // acetabular roof
      const neck = [a, b, { x: b.x + 40 * n.x, y: b.y + 40 * n.y }, { x: b.x + 40 * n.x + 60 * n.x - 20 * u.x, y: 396 }, { x: b.x - 40 * u.x, y: 396 }, { x: a.x + 70 * n.x, y: a.y + 70 * n.y }];
      svgEl('polygon', { class: 'dl-bone', points: neck.map(P).join(' ') }, bones);
      svgEl('circle', { class: 'dl-bone dl-epi', cx: e.c.x, cy: e.c.y, r: e.r }, bones);
      return 'Schematic AP view of a hip. Draw Klein\u2019s line along the superior border of the femoral neck, then say whether it meets the epiphysis.';
    },
    ahl() {
      const [a, b] = bsc.ref, u = { x: (b.x - a.x) / 190, y: (b.y - a.y) / 190 }, n = { x: -u.y, y: u.x }, c = bsc.capitellum;
      const shaft = [a, b, { x: b.x - 46 * n.x, y: b.y - 46 * n.y }, { x: a.x - 46 * n.x, y: a.y - 46 * n.y }];
      svgEl('polygon', { class: 'dl-bone', points: shaft.map(P).join(' ') }, bones);
      svgEl('ellipse', { class: 'dl-soft', cx: b.x - 20, cy: b.y + 50, rx: 62, ry: 48 }, bones); // distal humerus cartilage
      svgEl('circle', { class: 'dl-bone dl-epi', cx: c.c.x, cy: c.c.y, r: c.r }, bones);
      svgEl('rect', { class: 'dl-bone', x: c.c.x + 30, y: c.c.y + 20, width: 150, height: 34, rx: 10 }, bones); // forearm forward
      return 'Schematic lateral view of an elbow. Draw the anterior humeral line along the anterior cortex, then say where it crosses the capitellum.';
    },
    cobb() {
      vbEls = bsc.vertebrae.map((v) => svgEl('polygon', { class: 'dl-bone', points: D.vertebraCorners(v).map(P).join(' ') }, bones));
      return 'Schematic spine. Find the most tilted vertebrae at each end of the curve. Draw one line along the upper endplate of the top one and one along the lower endplate of the bottom one.';
    },
    baumann() {
      svgEl('polygon', { class: 'dl-bone', points: D.baumannBand(bsc).map(P).join(' ') }, bones);
      const [p1, p2] = bsc.physis, s2 = bsc.shaft[1], pm = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      svgEl('path', { class: 'dl-bone', d: `M ${P(s2)} L ${P(p1)} L ${P(p2)} Z` }, bones); // metaphysis flare
      svgEl('ellipse', { class: 'dl-bone dl-epi', cx: pm.x + 8, cy: pm.y + 22, rx: 34, ry: 18 }, bones); // capitellum below the physis
      svgEl('line', { class: 'dl-physis', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y }, bones);
      return 'Schematic AP view of an elbow. Draw the long axis of the humeral shaft, then a line along the lateral condylar physis.';
    },
    shenton() {
      const F = D.SHENTON.foramen;
      svgEl('path', { class: 'dl-bone', d: 'M 40 120 Q 150 70 230 150 L 226 210 Q 200 230 196 262 L 104 262 Q 90 200 40 190 Z' }, bones); // hemipelvis
      svgEl('ellipse', { class: 'dl-soft dl-hole', cx: F.cx, cy: F.cy, rx: F.rx, ry: F.ry }, bones); // obturator foramen, a gap in the bone
      svgEl('path', { class: 'dl-bone', transform: `translate(${f1(bsc.dx)} ${f1(bsc.dy)})`, d: 'M 236 176 m 0 0 a 34 34 0 1 1 0.1 0 Z M 250 200 L 300 240 L 330 396 L 270 396 L 262 290 Q 230 250 206 226 Z' }, bones);
      return 'Schematic AP view of a hip. Drag the three handles to trace Shenton\u2019s line along the top of the obturator foramen and on into the inferior femoral neck, check it, then say whether the arc is intact or broken.';
    },
    critoe() {
      const centres = { capitellum: [250, 250, 22], radialHead: [262, 318, 14], medialEpicondyle: [112, 214, 14], trochlea: [176, 262, 16], olecranon: [196, 196, 15], lateralEpicondyle: [292, 214, 10] };
      svgEl('path', { class: 'dl-soft', d: 'M 140 20 L 140 170 Q 100 210 110 236 Q 200 300 300 236 Q 300 200 262 170 L 262 20 Z' }, bones);
      svgEl('rect', { class: 'dl-soft', x: 234, y: 300, width: 56, height: 96, rx: 10 }, bones);
      svgEl('rect', { class: 'dl-soft', x: 150, y: 290, width: 66, height: 106, rx: 10 }, bones);
      centreEls = {};
      for (const [k, [x, y, r]] of Object.entries(centres)) {
        const g = svgEl('g', { class: 'dl-tap', tabindex: 0, role: 'button', 'aria-label': CNAMES[k] }, bones);
        svgEl('circle', { class: 'dl-bone dl-epi', cx: x, cy: y, r }, g);
        const at = D.vpt({ x, y }, sc.variant); // numbers sit in the unmirrored label layer, over the transformed centre
        const t = svgEl('text', { class: 'dl-num', x: f1(at.x), y: f1(at.y + 5) }, labels);
        centreEls[k] = { g, t, x: at.x, y: at.y, r: r * sc.variant.scale };
        const pick = () => { if (state !== 'draw' || tapOrder.includes(k)) return; tapOrder.push(k); t.textContent = String(tapOrder.length); g.classList.add('on'); if (hintTier >= 2) glow(D.hintGlow(sc, tapOrder)); if (tapOrder.length === 6) check(); };
        g.addEventListener('click', pick); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      }
      return 'Schematic AP view of an elbow with all six ossification centres shown. Tap them in the order they appear during childhood.';
    },
  };
  /** orientation words top left and a side marker top right, outside the mirrored group so they read normally */
  function drawLabels(lab) {
    svgEl('text', { class: 'dl-lab', x: 12, y: 22 }, labels).textContent = lab.view;
    if (lab.axis) svgEl('text', { class: 'dl-lab', x: 12, y: 38 }, labels).textContent = lab.axis;
    const m = svgEl('g', { class: 'dl-marker' }, labels);
    if (film) m.setAttribute('filter', 'url(#dl-f-burn)');
    svgEl('rect', { x: 352, y: 10, width: 36, height: 32, rx: 3 }, m);
    svgEl('text', { x: 370, y: 33 }, m).textContent = lab.side;
  }
  const CNAMES = { capitellum: 'Capitellum', radialHead: 'Radial head', medialEpicondyle: 'Medial (internal) epicondyle', trochlea: 'Trochlea', olecranon: 'Olecranon', lateralEpicondyle: 'Lateral (external) epicondyle' };

  // ---------- drawing helpers for overlays ----------
  function shape(s, cls, parent) {
    if (s.type === 'line') return svgEl('path', { class: cls, d: `M ${f1(s.p.x)} ${f1(s.p.y)} L ${f1(s.q.x)} ${f1(s.q.y)}` }, parent); // a path, so pathLength animates everywhere
    if (s.type === 'poly') return svgEl('polygon', { class: cls, points: s.pts.map(P).join(' ') }, parent);
    if (s.type === 'circle') return svgEl('circle', { class: cls, cx: f1(s.c.x), cy: f1(s.c.y), r: s.r }, parent);
    if (s.type === 'quad') return svgEl('path', { class: cls, d: quadD(s.pts) }, parent);
    if (s.type === 'ellipseTop') return svgEl('path', { class: cls, d: `M ${s.cx - s.rx} ${s.cy} A ${s.rx} ${s.ry} 0 0 1 ${s.cx + s.rx} ${s.cy}` }, parent);
    if (s.type === 'centre' && centreEls[s.key]) { const c = centreEls[s.key]; return svgEl('circle', { class: cls, cx: c.x, cy: c.y, r: c.r + 4 }, parent); }
    return null;
  }
  const glow = (shapes) => { glowG.replaceChildren(); for (const s of shapes) shape(s, 'dl-glow', glowG); };
  const refLine = ([p, q], cls = 'dl-refline') => {
    const v = { x: q.x - p.x, y: q.y - p.y }, at = { x1: p.x - v.x * 0.6, y1: p.y - v.y * 0.6, x2: q.x + v.x * 0.6, y2: q.y + v.y * 0.6 };
    svgEl('line', { class: 'dl-case', ...at }, overlay); svgEl('line', { class: cls, ...at }, overlay);
  };
  function errArc(drawn, ref) {
    const a = D.errorArc(drawn, ref);
    const g = svgEl('g', { class: 'dl-err', 'aria-hidden': 'true' }, overlay);
    svgEl('line', { class: 'dl-err-stub', x1: f1(a.stub[0].x), y1: f1(a.stub[0].y), x2: f1(a.stub[1].x), y2: f1(a.stub[1].y) }, g);
    if (a.deg >= 0.5) svgEl('path', { class: 'dl-err-arc', d: a.d }, g);
    svgEl('text', { class: 'dl-err-lab', x: f1(a.label.x), y: f1(a.label.y) }, g).textContent = `${a.deg}\u00b0`;
    return a.deg;
  }
  const said = (...ps) => out.replaceChildren(...ps.map((p) => txt('p', p)));
  const add = (...ps) => out.append(...ps.map((p) => txt('p', p)));

  // ---------- round lifecycle ----------
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function start() {
    clearTimers();
    bones.replaceChildren(); labels.replaceChildren(); glowG.replaceChildren(); overlay.replaceChildren(); ink.replaceChildren(); answers.replaceChildren(); out.replaceChildren();
    lines = []; arc = null; tapOrder = []; state = 'draw'; mode = 'scored'; hintTier = 0; vbEls = [];
    bsc = drill === 'critoe' ? { id: 'critoe' } : D[drill](seed);
    const v = tol().vary ? D.variant(seed) : D.IDENTITY;
    sc = D.applyVariant(bsc, v); // what is drawn and scored; bsc is drawn inside the same transform
    const m = `matrix(${D.variantMatrix(v).map((n) => +n.toFixed(4)).join(' ')})`;
    scene.setAttribute('transform', m); if (loupeG) loupeG.setAttribute('transform', m);
    const p = fig[drill](), lab = D.figureLabel(drill, v.mirror);
    drawLabels(lab); prompt.textContent = p; title.textContent = `${p} ${lab.say}`;
    for (let i = 0; i < NEED_LINES[drill]; i++) lines.push(makeLine({ x: 40, y: 330 - i * 40 }, { x: 140, y: 330 - i * 40 }, i));
    if (drill === 'shenton') arc = makeArc();
    btnCheck.hidden = drill === 'critoe'; btnCheck.disabled = false; btnNext.hidden = true;
    btnCheck.textContent = drill === 'shenton' ? 'Check my arc' : 'Check my lines';
    btnHint.disabled = false; btnHint.textContent = 'Hint'; btnShow.disabled = false;
    document.querySelectorAll('[data-drill]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.drill === drill)));
    renderTally();
  }
  function choices(opts, cb) {
    answers.replaceChildren();
    for (const o of opts) { const b = txt('button', LABEL[o] || o, 'dl-btn alt'); b.type = 'button'; b.addEventListener('click', () => { answers.querySelectorAll('button').forEach((x) => (x.disabled = true)); cb(o); }); answers.append(b); }
    const first = answers.querySelector('button'); if (first) first.focus();
  }
  const LABEL = { intersects: 'It meets the epiphysis', misses: 'It misses', anterior: 'Anterior third', middle: 'Middle third', posterior: 'Posterior third', intact: 'Intact', broken: 'Broken' };
  const READ_OPTS = { klein: ['intersects', 'misses'], ahl: ['anterior', 'middle', 'posterior', 'misses'], shenton: ['intact', 'broken'] };
  function lockAids() { btnHint.disabled = true; btnShow.disabled = true; }

  // record an attempt unless the figure was shown; a shown figure was recorded when Show me was pressed
  function record(pass, angleError = null) {
    if (mode !== 'shown') tally = D.recordAttempt(tally, drill, { mode, pass, angleError });
    keepTally(); renderTally();
  }

  function check() {
    state = 'done'; btnCheck.disabled = true; lockAids();
    const L = lines.map((l) => [l.a, l.b]), t = tolNow();
    if (drill === 'klein' || drill === 'ahl') {
      const r = D.scoreLine(L[0], sc.ref, t); refLine(sc.ref);
      if (!r.valid) said('Line too short to judge.', 'Dashed teal: the reference line.');
      else {
        errArc(L[0], sc.ref); const why = D.explainMiss(r, t);
        said(`${r.pass ? 'Line within tolerance.' : 'Line outside tolerance.'} Angle off by ${r.angleError}\u00b0, ${r.offset} units from the reference.`, ...(why ? [why.text] : []), 'Dashed teal: the reference line. Red arc: the angle between your line and the reference direction.');
      }
      choices(READ_OPTS[drill], (a) => reveal(a, { linePass: !!r.pass, angleError: r.valid ? r.angleError : null }));
    } else if (drill === 'cobb') {
      const r = D.scoreCobb(L, sc, t.cobb); refLine(sc.refTop); refLine(sc.refBottom);
      vbEls[sc.upper].classList.add('dl-endv'); vbEls[sc.lower].classList.add('dl-endv');
      if (r.valid) {
        if (!r.upper.ok) vbEls[r.upper.chosen].classList.add('dl-wrongv');
        if (!r.lower.ok) vbEls[r.lower.chosen].classList.add('dl-wrongv');
        errArc(r.upper.line, sc.refTop); errArc(r.lower.line, sc.refBottom);
      }
      said(...D.cobbFeedback(r), 'Teal: the end vertebrae and their reference lines. Red outline: a vertebra you chose instead. Red arcs: the angle between each of your lines and its reference.',
        'Morrissy found 95% limits of about 5\u00b0 for one observer re-measuring the same film after choosing the end vertebrae, and about 7\u00b0 between observers.');
      record(!!r.pass, r.valid ? r.error : null); next();
    } else if (drill === 'baumann') {
      const a1 = D.scoreLine(L[0], sc.shaft, t), a2 = D.scoreLine(L[1], sc.physis, t); refLine(sc.shaft); refLine(sc.physis);
      if (!a1.valid || !a2.valid) { said('Draw both lines before checking; one is too short to judge.'); record(false); next(); return; }
      errArc(L[0], sc.shaft); errArc(L[1], sc.physis);
      const mine = Math.round(D.angleBetween(L[0], L[1]) * 10) / 10, diff = Math.round(Math.abs(mine - sc.baumann) * 10) / 10;
      const pass = a1.pass && a2.pass;
      said(`Shaft line off by ${a1.angleError}\u00b0; physis line off by ${a2.angleError}\u00b0. Your Baumann angle ${mine}\u00b0; reference ${sc.baumann}\u00b0. ${pass ? 'Both lines within tolerance.' : 'Not yet: both lines need to be within tolerance.'}`,
        ...[D.explainMiss(a1, t, 'shaft line'), D.explainMiss(a2, t, 'physis line')].filter(Boolean).map((w) => w.text),
        `Williamson measured a mean of 72\u00b0 (SD 4\u00b0) in 114 normal elbows; 95% lay between 64\u00b0 and 81\u00b0. This schematic is ${sc.within95 ? 'inside' : 'outside'} that range.`);
      record(pass, diff); next();
    } else if (drill === 'shenton') {
      const r = D.scoreArc([arc.p0, arc.m, arc.p2], D.shentonRef(sc.variant), t.arc);
      showShentonRef();
      said(r.valid ? `Your arc sits ${r.meanDist} units from the smooth arc on average, ${r.pass ? 'within' : 'outside'} ${Math.round(t.arc * 10) / 10} units. The reading below is what counts.` : 'Arc too short to judge. The reading below is what counts.',
        'Dashed teal: the smooth arc. Solid white: the inferior femoral neck on this figure.');
      choices(READ_OPTS.shenton, (a) => reveal(a, {}));
    } else if (drill === 'critoe') {
      const r = D.scoreCritoe(tapOrder);
      said(r.pass ? 'Correct order.' : 'Not the usual order: capitellum, radial head, medial epicondyle, trochlea and olecranon (either order), lateral epicondyle.',
        r.medialBeforeTrochlea ? 'You put the medial epicondyle before the trochlea, which is the safety rule.' : 'Medial epicondyle comes before trochlea. A trochlea with no medial epicondyle in place suggests an avulsed, possibly trapped, epicondyle.');
      record(!!r.pass); next();
    }
  }
  function showShentonRef() {
    const S = D.shentonOverlay(sc), d = `${quadD(S.medial)} Q ${f1(S.lateral[1].x)} ${f1(S.lateral[1].y)} ${f1(S.lateral[2].x)} ${f1(S.lateral[2].y)}`;
    svgEl('path', { class: 'dl-case', d }, overlay); svgEl('path', { class: 'dl-refline', d }, overlay);
    svgEl('path', { class: 'dl-case', d: quadD(S.neck) }, overlay); svgEl('path', { class: 'dl-arc', d: quadD(S.neck) }, overlay);
  }
  function reveal(a, { linePass = true, angleError = null }) {
    state = 'done';
    const right = a === sc.answer;
    add(`${right ? 'Right' : 'Not quite'}: ${(LABEL[sc.answer] || sc.answer).toLowerCase()}.`);
    if (drill === 'klein') add('In Green\u2019s study the classic sign caught only 40.3% of slips; measuring the width of epiphysis beyond the line on both sides raised sensitivity to 79%.');
    if (drill === 'ahl') add('In Herman\u2019s 60 normal elbows, under age 4 the line passed nearly equally through the anterior or middle third; from 4 to 9 it passed through the middle third in 62%.');
    if (drill === 'shenton') add('A broken arc supports subluxation or dislocation, but a rotated pelvis can break it too.');
    if (mode === 'shown') add('Shown figure: not counted in your tally.');
    record(right && linePass, angleError); next();
  }
  function next() { btnNext.hidden = false; btnNext.focus(); }

  // ---------- hints: tier 1 words, tier 2 highlight ----------
  btnHint.addEventListener('click', () => {
    if (state !== 'draw' || hintTier >= 2) return;
    hintTier += 1; if (mode === 'scored') mode = 'hinted';
    if (hintTier === 1) { add(`Hint: ${D.hintText(drill)}`); btnHint.textContent = 'Stronger hint'; }
    else { glow(D.hintGlow(sc, tapOrder)); add(drill === 'critoe' ? 'Glowing: the next centre in the usual order.' : 'Glowing: the structure to draw along.'); btnHint.disabled = true; }
    add('This figure will be recorded as hinted.');
  });

  // ---------- Show me: worked demonstration, step by step ----------
  btnShow.addEventListener('click', () => {
    if (state !== 'draw') return;
    state = 'demo'; mode = 'shown'; lockAids(); btnCheck.hidden = true;
    tally = D.recordAttempt(tally, drill, { mode: 'shown' }); keepTally(); renderTally();
    ink.replaceChildren(); glowG.replaceChildren();
    const steps = D.demoSteps(sc), still = reducedMotion();
    out.replaceChildren(txt('p', 'Worked demonstration. This figure is marked as shown and does not count towards your score.'));
    const ol = txt('ol', '', 'dl-steps'); out.append(ol);
    const run = (i) => {
      const s = steps[i];
      ol.append(txt('li', s.caption));
      for (const g of s.glow || []) shape(g, 'dl-glow', glowG);
      for (const d of s.draw || []) { const el = shape(d, still ? 'dl-demo' : 'dl-demo dl-anim', overlay); if (el) el.setAttribute('pathLength', '1'); }
      for (const [k, label] of s.label || []) if (centreEls[k]) { centreEls[k].t.textContent = label; centreEls[k].g.classList.add('on'); }
      if (i === steps.length - 1) {
        if (drill === 'cobb') { vbEls[sc.upper].classList.add('dl-endv'); vbEls[sc.lower].classList.add('dl-endv'); }
        if (READ_OPTS[drill]) { add('Now read the figure. Your answer is not counted.'); choices(READ_OPTS[drill], (a) => reveal(a, {})); }
        else { state = 'done'; next(); }
      }
    };
    if (still) steps.forEach((_, i) => run(i));
    else steps.forEach((_, i) => timers.push(setTimeout(() => run(i), i * 1400)));
  });

  // the keep-on-this-device box sits under the tally note
  const tallyNote = document.querySelector('.dl-tallys .dl-note');
  if (KEEP && tallyNote) KEEP.toggle(tallyNote.parentNode.insertBefore(document.createElement('div'), tallyNote.nextSibling), (on) => { if (on) keepTally(); });

  // ---------- session tally ----------
  function renderTally() {
    const r = D.tallyRow(tally, drill), lv = D.tolFor(level).label;
    const extras = [r.hinted ? `${r.hinted} hinted` : '', r.shown ? `${r.shown} shown` : ''].filter(Boolean).join(', ');
    score.textContent = r.attempts
      ? `${NAMES[drill]}: ${r.passes} of ${r.attempts} passed \u00b7 streak ${r.streak} (best ${r.best})${r.meanError === null ? '' : ` \u00b7 mean angle error ${r.meanError}\u00b0`}${extras ? ` \u00b7 ${extras}` : ''} \u00b7 ${lv} level`
      : `${NAMES[drill]}: no attempts yet this session${r.shown ? ` (${r.shown} shown)` : ''} \u00b7 ${lv} level`;
    if (!tallyBody) return;
    tallyBody.replaceChildren(...Object.keys(NAMES).map((k) => {
      const t = D.tallyRow(tally, k), tr = document.createElement('tr');
      if (k === drill) tr.className = 'on';
      const cells = [NAMES[k], `${t.passes} / ${t.attempts}`, `${t.streak} (${t.best})`, t.meanError === null ? '\u2013' : `${t.meanError}\u00b0`, `${t.hinted} / ${t.shown}`];
      cells.forEach((c, i) => tr.append(txt(i === 0 ? 'th' : 'td', c)));
      tr.firstChild.setAttribute('scope', 'row');
      return tr;
    }));
  }
  function setLevel(l) {
    const was = !!tol().vary; level = l;
    document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
    if (note) note.textContent = D.tolNote(level);
    renderTally();
    if (sc && was !== !!tol().vary) start(); // into or out of Varied: redraw this figure with or without its variant
  }
  // Film look (default) or the round-1 line drawing. Only classes and filter attributes change; nothing is rebuilt.
  function setLook(l) {
    film = l !== 'line';
    host.classList.toggle('dl-film', film);
    if (film) tex.setAttribute('filter', 'url(#dl-f-film)'); else tex.removeAttribute('filter');
    labels.querySelectorAll('.dl-marker').forEach((g) => (film ? g.setAttribute('filter', 'url(#dl-f-burn)') : g.removeAttribute('filter')));
    document.querySelectorAll('[data-look]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.look === 'line') !== film)));
  }

  btnCheck.addEventListener('click', () => { if (state === 'draw') check(); });
  btnNext.addEventListener('click', () => { seed += 1; start(); });
  document.querySelectorAll('[data-drill]').forEach((b) => b.addEventListener('click', () => { drill = b.dataset.drill; seed = 1 + Math.floor(Math.random() * 100000); history.replaceState(null, '', `#${drill}`); start(); }));
  document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => setLevel(b.dataset.level)));
  document.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => setLook(b.dataset.look)));

  // sources, from drills.js so page and code cite the same records
  document.querySelectorAll('.dl-src').forEach((ol) => ol.dataset.src.split(' ').forEach((k) => {
    const s = D.SOURCES[k]; if (!s) return; const li = txt('li', s.cite + ' ');
    if (s.pmid) { const a = txt('a', `PMID ${s.pmid}`); a.href = `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/`; a.rel = 'noopener'; li.append(a); }
    if (s.doi) { if (s.pmid) li.append(' \u00b7 '); const a = txt('a', `doi:${s.doi}`); a.href = `https://doi.org/${s.doi}`; a.rel = 'noopener'; li.append(a); }
    if (s.href) { const a = txt('a', 'Atlas page'); a.href = s.href; li.append(a); }
    if (s.via) li.append(` (cited on ${s.via})`);
    ol.append(li);
  }));
  // a link such as /lab/draw-the-line/#ahl opens that drill
  const fromHash = () => { const h = location.hash.slice(1); return NEED_LINES[h] !== undefined && h !== drill ? h : null; };
  drill = fromHash() || drill;
  addEventListener('hashchange', () => { const h = fromHash(); if (h) { drill = h; start(); } });
  setLook('film');
  setLevel('standard');
  start();
})();
