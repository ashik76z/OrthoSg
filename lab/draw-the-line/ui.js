'use strict';
// /lab/draw-the-line: draws the figures and handles drawing, hints, worked demonstrations and the session tally.
// Nothing is sent. The tally lives in a variable and is gone when the tab closes, unless the learner ticks
// "Keep my progress on this device" (keep.js), which keeps it in this browser only.
// Two stacked SVGs: the figure (pictures of real bone shapes, placed by the moves in drills.js) below, and the lines, handles, hints and
// reference overlays above it, unfiltered, so dragging never repaints or regenerates the filtered figure.
(() => {
  const D = window.OSG_DRILLS, FIG = window.OSG_FIGURES;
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
  svgEl('rect', { class: 'dl-vig', x: 0, y: 0, width: 400, height: 400, fill: 'url(#dl-g-vig)' }, back);
  const scene = svgEl('g', { id: 'dl-scene' }, back);
  const haze = svgEl('g', { class: 'dl-haze', 'aria-hidden': 'true' }, scene);
  const tex = svgEl('g', { class: 'dl-tex' }, scene);
  const bones = svgEl('g', { id: 'dl-bones' }, tex);
  const labels = svgEl('g', { class: 'dl-labels', 'aria-hidden': 'true' }, back); // never mirrored, so the words read

  // ---------- the drawing layer ----------
  const svg = svgEl('svg', { viewBox: '0 0 400 400', class: 'dl-svg dl-top', role: 'group', 'aria-labelledby': 'dl-svg-t' }, host);
  const title = svgEl('title', { id: 'dl-svg-t' }, svg);
  const glowG = svgEl('g', { class: 'dl-glowg', 'aria-hidden': 'true' }, svg);
  const overlay = svgEl('g', { class: 'dl-ref' }, svg);
  const ink = svgEl('g', { class: 'dl-ink' }, svg);
  const out = $('dl-out'), prompt = $('dl-prompt'), answers = $('dl-answers');
  const btnCheck = $('dl-check'), btnNext = $('dl-next'), btnHint = $('dl-hint'), btnShow = $('dl-show'), linkOn = $('dl-on'), bar = document.querySelector('.dl-bar'), work = $('dl-work');
  const loupe = $('dl-loupe'), note = $('dl-note'), score = $('dl-score'), tallyBody = $('dl-tally-body');

  const NAMES = { klein: 'Klein\u2019s line', ahl: 'Anterior humeral line', cobb: 'Cobb angle', baumann: 'Baumann\u2019s angle', shenton: 'Shenton\u2019s line', critoe: 'CRITOE order' };
  const NEED_LINES = { klein: 1, ahl: 1, cobb: 2, baumann: 2, shenton: 0, critoe: 0 };
  // on a phone the drills are one drop-down that names all six, made from the buttons so the list is written once
  const drillButtons = [...document.querySelectorAll('[data-drill]')], jump = document.createElement('select');
  jump.id = 'dl-jump';
  { const l = txt('label', 'Drill', 'osg-jump'); for (const b of drillButtons) { const o = txt('option', b.textContent); o.value = b.dataset.drill; jump.append(o); } l.append(jump); document.querySelector('.dl-pick').prepend(l); }
  const stacked = window.matchMedia('(max-width:860px) and (min-height:501px),(max-width:599px)'); // the same words as in drills.css
  let drill = 'klein', seed = 1, level = 'standard', sc = null, bsc = null, lines = [], arc = null, tapOrder = [], state = 'draw', film = false;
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
    const hit = svgEl('circle', { r: 24, class: 'dl-h-hit' }); ink.prepend(hit); // unseen, wider than the handle, so a fingertip finds it on a small figure; under every handle, so it never covers one
    const hc = svgEl('circle', { r: 13, class: 'dl-h-case' }, ink); // dark ring keeps the handle visible on pale bone
    const h = svgEl('circle', { r: 11, class: 'dl-h', tabindex: 0, role: 'slider', 'aria-label': `${label}. Arrow keys move it; hold Shift for larger steps.`, 'aria-valuetext': '' }, ink);
    const sync = () => { for (const c of [hit, hc, h]) { c.setAttribute('cx', obj[key].x); c.setAttribute('cy', obj[key].y); } h.setAttribute('aria-valuetext', `x ${Math.round(obj[key].x)}, y ${Math.round(obj[key].y)}`); onMove(); };
    const grab = (e) => { if (state !== 'draw') return; h.setPointerCapture(e.pointerId); h.dataset.drag = '1'; h.dataset.touch = e.pointerType === 'touch' ? '1' : ''; };
    h.addEventListener('pointerdown', grab); hit.addEventListener('pointerdown', grab);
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

  // ---------- figures: pictures of bone, one sheet per figure and look, each piece cut out of the sheet and moved into place ----------
  const FIGURE_OF = { klein: 'hip', shenton: 'hip', ahl: 'ahl', cobb: 'cobb', baumann: 'baumann', critoe: 'critoe' };
  const sheet = () => `/lab/draw-the-line/bones/${FIGURE_OF[drill]}-${film ? 'film' : 'bone'}.webp`;
  function drawPose() {
    const F = FIG[FIGURE_OF[drill]], [W, H] = F.sheet, href = sheet();
    for (const [id, m] of bsc.pose) {
      const p = F.parts.find((q) => q.id === id), [u0, v0, u1, v1] = p.box, w = u1 - u0, h = v1 - v0;
      const g = svgEl('g', { transform: `matrix(${m.map((n) => +n.toFixed(4)).join(' ')})`, class: `dl-piece${p.kind ? ` dl-${p.kind}` : ''}` }, bones);
      const s = svgEl('svg', { x: u0, y: v0, width: w, height: h, viewBox: `${p.at[0]} ${p.at[1]} ${w * F.k} ${h * F.k}`, preserveAspectRatio: 'none' }, g);
      svgEl('image', { width: W, height: H, href }, s).addEventListener('error', () => { $('dl-out').textContent = 'The bone picture did not load, so this drill cannot be used yet. Check the connection and reload the page.'; }, { once: true });
    }
  }
  const fig = {
    klein: () => 'AP view of a hip. Draw Klein\u2019s line along the superior border of the femoral neck, then say whether it meets the epiphysis.',
    ahl: () => 'Lateral view of an elbow with a supracondylar fracture. Draw the anterior humeral line along the anterior cortex, then say where it crosses the capitellum.',
    cobb() {
      vbEls = bsc.vertebrae.map((v) => svgEl('polygon', { class: 'dl-vb', points: D.vertebraCorners(v).map(P).join(' ') }, bones));
      return 'Spine from the front. Find the most tilted vertebrae at each end of the curve. Draw one line along the upper endplate of the top one and one along the lower endplate of the bottom one.';
    },
    baumann: () => 'AP view of an elbow with a supracondylar fracture. Draw the long axis of the humeral shaft, then a line along the lateral condylar physis.',
    shenton: () => 'AP view of a hip. Drag the three handles to trace Shenton\u2019s line along the top of the obturator foramen and on into the inferior femoral neck, check it, then say whether the arc is intact or broken.',
    critoe() {
      centreEls = {};
      for (const k of ['olecranon', 'trochlea', 'capitellum', 'radialHead', 'medialEpicondyle', 'lateralEpicondyle']) {
        const g = svgEl('g', { class: 'dl-tap', tabindex: 0, role: 'button', 'aria-label': CNAMES[k] }, bones);
        const es = (k === 'trochlea' ? ['trochlea', 'trochlea2'] : [k]).map((e) => bsc.centres[e]);
        for (const e of es) svgEl('ellipse', { class: `dl-spot${k === 'olecranon' ? ' dl-behind' : ''}`, cx: e.x, cy: e.y, rx: Math.max(14, e.rx + 2), ry: Math.max(11, e.ry + 2) }, g);
        const e = k === 'trochlea' ? es[1] : es[0], at = D.vpt(e, sc.variant), z = sc.variant.scale; // numbers sit in the unmirrored label layer, over the transformed centre
        const t = svgEl('text', { class: 'dl-num', x: f1(at.x), y: f1(at.y + 5) }, labels);
        centreEls[k] = { g, t, pick: () => pick(), spots: es.map((q) => { const c = D.vpt(q, sc.variant); return { cx: c.x, cy: c.y, rx: (q.rx + 4) * z, ry: (q.ry + 4) * z }; }) };
        const pick = () => { if (state !== 'draw' || tapOrder.includes(k)) return; tapOrder.push(k); t.textContent = String(tapOrder.length); g.classList.add('on'); if (hintTier >= 2) glow(D.hintGlow(sc, tapOrder)); if (tapOrder.length === 6) check(); };
        g.addEventListener('click', pick); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      }
      return 'AP view of an elbow with all six ossification centres shown in amber. The olecranon lies behind the humerus, so its place is dashed. Tap the centres in the order they appear during childhood.';
    },
  };
  /** orientation words top left and a side marker top right, outside the mirrored group so they read normally */
  function drawLabels(lab) {
    svgEl('text', { class: 'dl-lab', x: 12, y: 22 }, labels).textContent = lab.view;
    if (lab.axis) svgEl('text', { class: 'dl-lab', x: 12, y: 38 }, labels).textContent = lab.axis;
    svgEl('text', { class: 'dl-lab dl-sim', x: 388, y: 60, 'text-anchor': 'end' }, labels).textContent = 'SIMULATED';
    const m = svgEl('g', { class: 'dl-marker' }, labels);
    if (film) m.setAttribute('filter', 'url(#dl-f-burn)');
    svgEl('rect', { x: 352, y: 10, width: 36, height: 32, rx: 3 }, m);
    svgEl('text', { x: 370, y: 33 }, m).textContent = lab.side;
  }
  // small centres: a tap just outside one still counts for the nearest, so a fingertip need not hit the bone exactly
  host.addEventListener('click', (e) => {
    if (drill !== 'critoe' || state !== 'draw' || e.target.closest('.dl-tap')) return;
    const p = toSvg(e); let best = null, gap = 18;
    for (const c of Object.values(centreEls)) for (const q of c.spots) {
      const dx = p.x - q.cx, dy = p.y - q.cy, l = Math.hypot(dx, dy), d = l - 1 / Math.hypot(dx / l / q.rx, dy / l / q.ry); // distance to the edge of the ellipse
      if (d < gap) { gap = d; best = c; }
    }
    if (best) best.pick();
  });
  const CNAMES = { capitellum: 'Capitellum', radialHead: 'Radial head', medialEpicondyle: 'Medial (internal) epicondyle', trochlea: 'Trochlea', olecranon: 'Olecranon', lateralEpicondyle: 'Lateral (external) epicondyle' };

  // ---------- drawing helpers for overlays ----------
  function shape(s, cls, parent) {
    if (s.type === 'line') return svgEl('path', { class: cls, d: `M ${f1(s.p.x)} ${f1(s.p.y)} L ${f1(s.q.x)} ${f1(s.q.y)}` }, parent); // a path, so pathLength animates everywhere
    if (s.type === 'poly') return svgEl('polygon', { class: cls, points: s.pts.map(P).join(' ') }, parent);
    if (s.type === 'circle') return svgEl('circle', { class: cls, cx: f1(s.c.x), cy: f1(s.c.y), r: s.r }, parent);
    if (s.type === 'quad') return svgEl('path', { class: cls, d: quadD(s.pts) }, parent);
    if (s.type === 'centre' && centreEls[s.key]) { const g = svgEl('g', {}, parent); for (const c of centreEls[s.key].spots) svgEl('ellipse', { class: cls, ...c }, g); return g; }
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
    clearTimers(); close3d();
    bones.replaceChildren(); labels.replaceChildren(); glowG.replaceChildren(); overlay.replaceChildren(); ink.replaceChildren(); answers.replaceChildren(); out.replaceChildren();
    lines = []; arc = null; tapOrder = []; state = 'draw'; mode = 'scored'; hintTier = 0; vbEls = [];
    bsc = D[drill](seed);
    const v = tol().vary ? D.variant(seed) : D.IDENTITY;
    sc = D.applyVariant(bsc, v); // what is drawn and scored; bsc is drawn inside the same transform
    const m = `matrix(${D.variantMatrix(v).map((n) => +n.toFixed(4)).join(' ')})`;
    scene.setAttribute('transform', m); if (loupeG) loupeG.setAttribute('transform', m);
    drawPose();
    const p = fig[drill](), lab = D.figureLabel(drill, v.mirror);
    haze.replaceChildren(); if (film) svgEl('use', { href: '#dl-bones', filter: 'url(#dl-f-haze)' }, haze);
    drawLabels(lab); prompt.textContent = p; title.textContent = `${p} ${lab.say}`;
    for (let i = 0; i < NEED_LINES[drill]; i++) lines.push(makeLine({ x: 40, y: 330 - i * 40 }, { x: 140, y: 330 - i * 40 }, i));
    if (drill === 'shenton') arc = makeArc();
    btnCheck.hidden = drill === 'critoe'; btnCheck.disabled = false; btnNext.hidden = true; linkOn.hidden = true; bar.classList.remove('done');
    btnCheck.textContent = drill === 'shenton' ? 'Check my arc' : 'Check my lines';
    btnHint.hidden = btnShow.hidden = false; btnHint.disabled = false; btnHint.textContent = 'Hint';
    drillButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.drill === drill)));
    jump.value = drill;
    renderTally();
  }
  function choices(opts, cb) {
    answers.replaceChildren();
    for (const o of opts) { const b = txt('button', LABEL[o] || o, 'dl-btn alt'); b.type = 'button'; b.addEventListener('click', () => { answers.querySelectorAll('button').forEach((x) => (x.disabled = true)); cb(o); }); answers.append(b); }
    const first = answers.querySelector('button'); if (first) first.focus({ preventScroll: true });
    if (!stacked.matches) showOut();
  }
  const LABEL = { intersects: 'It meets the epiphysis', misses: 'It misses', anterior: 'Anterior third', middle: 'Middle third', posterior: 'Posterior third', intact: 'Intact', broken: 'Broken' };
  const READ_OPTS = { klein: ['intersects', 'misses'], ahl: ['anterior', 'middle', 'posterior', 'misses'], shenton: ['intact', 'broken'] };
  // a spent button leaves the bar, so the bar holds only what can be pressed now
  function lockAids() { btnCheck.hidden = btnHint.hidden = btnShow.hidden = true; }

  // record an attempt unless the figure was shown; a shown figure was recorded when Show me was pressed
  function record(pass, angleError = null) {
    if (mode !== 'shown') tally = D.recordAttempt(tally, drill, { mode, pass, angleError });
    keepTally(); renderTally();
  }

  function check() {
    close3d(); state = 'done'; lockAids();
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
        `Williamson measured a mean of 72\u00b0 (SD 4\u00b0) in 114 normal elbows; 95% lay between 64\u00b0 and 81\u00b0. This figure is ${sc.within95 ? 'inside' : 'outside'} that range.`);
      record(pass, diff); next();
    } else if (drill === 'shenton') {
      const r = D.scoreArc([arc.p0, arc.m, arc.p2], D.shentonRef(sc.variant), t.arc);
      showShentonRef();
      said(r.valid ? `Your arc sits ${r.meanDist} units from the smooth arc on average, ${r.pass ? 'within' : 'outside'} ${Math.round(t.arc * 10) / 10} units. The reading below is what counts.` : 'Arc too short to judge. The reading below is what counts.',
        'Dashed teal: the smooth arc, fitted to the foramen and the neck before the hip moved. Solid white: the inferior femoral neck on this figure.');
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
  // ---------- the end of a drill: one way on, and the same drill again beside it ----------
  // The way on is the lesson's next step when this drill is that lesson's own (the list under the page names both), then the next drill, then the viva.
  const lesson = document.querySelector('.osg-route[data-from]'), order = Object.keys(NAMES);
  function wayOn() {
    const step = lesson && lesson.dataset.from === drill ? lesson.querySelector('li.next a') : null;
    if (step) return [step.getAttribute('href'), step.textContent.charAt(0).toLowerCase() + step.textContent.slice(1)];
    const k = order[order.indexOf(drill) + 1];
    return k ? [`#${k}`, NAMES[k]] : ['/viva', 'this week\u2019s viva'];
  }
  function next() {
    const [href, name] = wayOn();
    linkOn.href = href; linkOn.textContent = `Next: ${name}`;
    linkOn.hidden = btnNext.hidden = false; btnNext.textContent = 'Another figure';
    bar.classList.add('done'); linkOn.focus({ preventScroll: true }); showOut();
  }
  // on a phone the words sit under the figure: bring them up over the button bar when something is added
  const behavior = () => (reducedMotion() ? 'auto' : 'smooth');
  function showOut() {
    if (!stacked.matches) { bar.scrollIntoView({ block: 'nearest', behavior: behavior() }); return; }
    out.style.scrollMarginBottom = `${bar.offsetHeight + 8}px`; out.scrollIntoView({ block: 'nearest', behavior: behavior() });
  }
  new ResizeObserver(() => work.style.setProperty('--dl-text', `${prompt.offsetHeight}px`)).observe(prompt);
  // a new figure: back up to the instruction if it has scrolled away, and move focus to it when the button that was pressed has gone
  function toTask(focus) {
    const shell = document.querySelector('.osg-shell');
    if (prompt.getBoundingClientRect().top < (shell ? shell.offsetHeight : 0)) work.scrollIntoView({ block: 'start', behavior: behavior() });
    if (focus) { prompt.tabIndex = -1; prompt.focus({ preventScroll: true }); }
  }

  // ---------- hints: tier 1 words, tier 2 highlight ----------
  btnHint.addEventListener('click', () => {
    if (state !== 'draw' || hintTier >= 2) return;
    close3d(); hintTier += 1; if (mode === 'scored') mode = 'hinted';
    if (hintTier === 1) { add(`Hint: ${D.hintText(drill)}`); btnHint.textContent = 'Stronger hint'; }
    else { glow(D.hintGlow(sc, tapOrder)); add(drill === 'critoe' ? 'Glowing: the next centre in the usual order.' : 'Glowing: the structure to draw along.'); btnHint.disabled = true; }
    add('This figure will be recorded as hinted.'); showOut();
  });

  // ---------- Show me: worked demonstration, step by step ----------
  btnShow.addEventListener('click', () => {
    if (state !== 'draw') return;
    close3d(); state = 'demo'; mode = 'shown'; lockAids();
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
      showOut();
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
  // 3D bone (default) or a simulated film of the same bones in the same place. Only the picture sheet and the film effects change.
  function setLook(l) {
    film = l === 'film';
    host.classList.toggle('dl-film', film);
    if (film) tex.setAttribute('filter', 'url(#dl-f-film)'); else tex.removeAttribute('filter');
    bones.querySelectorAll('image').forEach((i) => i.setAttribute('href', sheet()));
    haze.replaceChildren(); if (film) svgEl('use', { href: '#dl-bones', filter: 'url(#dl-f-haze)' }, haze);
    labels.querySelectorAll('.dl-marker').forEach((g) => (film ? g.setAttribute('filter', 'url(#dl-f-burn)') : g.removeAttribute('filter')));
    document.querySelectorAll('[data-look]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.look === 'film') === film)));
  }

  // ---------- turn the same figure in 3D: loaded only when asked for. Lines are drawn on the measuring view alone, because turning a bone changes its angles ----------
  const btn3d = $('dl-3d'), box3d = $('dl-3d-box'), say3d = $('dl-3d-say');
  let on3d = false;
  function close3d() { if (!on3d) return; on3d = false; box3d.hidden = true; btn3d.textContent = 'Turn in 3D'; btn3d.setAttribute('aria-pressed', 'false'); say3d.textContent = ''; }
  btn3d.addEventListener('click', async () => {
    if (on3d) { close3d(); return; }
    on3d = true; box3d.hidden = false; btn3d.textContent = 'Back to the measuring view'; btn3d.setAttribute('aria-pressed', 'true'); say3d.textContent = 'Loading the 3D bones (about 0.6 MB).';
    const M = D.variantMatrix(sc.variant), id = FIGURE_OF[drill];
    try {
      const v = await import('/lab/draw-the-line/view3d.js');
      if (!on3d) return;
      await v.show(box3d, id, bsc.pose.map(([part, m]) => ({ id: part, m: D.chain(M, m) })));
      if (on3d) say3d.textContent = 'Drag, or use the arrow keys, to turn the bones. Go back to the measuring view to draw: turning a bone changes the angles you would measure.';
    } catch { close3d(); say3d.textContent = 'The 3D view could not start in this browser. The measuring view works without it.'; }
  });

  btnCheck.addEventListener('click', () => { if (state === 'draw') check(); });
  btnNext.addEventListener('click', () => { seed += 1; start(); toTask(true); });
  const choose = (k) => { drill = k; seed = 1 + Math.floor(Math.random() * 100000); history.replaceState(null, '', `#${drill}`); start(); toTask(false); };
  drillButtons.forEach((b) => b.addEventListener('click', () => choose(b.dataset.drill)));
  jump.addEventListener('change', () => choose(jump.value));
  document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => setLevel(b.dataset.level)));
  document.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => setLook(b.dataset.look)));

  // sources, from drills.js so page and code cite the same records
  document.querySelectorAll('.dl-src').forEach((ol) => ol.dataset.src.split(' ').forEach((k) => {
    const s = D.SOURCES[k]; if (!s) return; const li = txt('li', s.cite + ' ');
    if (s.pmid) { const a = txt('a', `PMID ${s.pmid}`); a.href = `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/`; a.rel = 'noopener'; li.append(a); }
    if (s.doi) { if (s.pmid) li.append(' \u00b7 '); const a = txt('a', `doi:${s.doi}`); a.href = `https://doi.org/${s.doi}`; a.rel = 'noopener'; li.append(a); }
    // drills.js also names the Atlas page behind a source (href, via). The Atlas is offline (see _archive/README.md), so neither is shown.
    ol.append(li);
  }));
  // a link such as /lab/draw-the-line/#ahl opens that drill
  const fromHash = () => { const h = location.hash.slice(1) || 'klein'; return NEED_LINES[h] !== undefined && h !== drill ? h : null; };
  drill = fromHash() || drill;
  addEventListener('hashchange', () => { const h = fromHash(); if (h) { drill = h; start(); toTask(true); } });
  setLook('bone');
  setLevel('standard');
  start();
})();
