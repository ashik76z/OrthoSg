'use strict';
// /lab/draw-the-line: renders the schematic drills and handles drawing. Nothing is stored or sent.
(() => {
  const D = window.OSG_DRILLS;
  const host = document.getElementById('dl-stage');
  if (!D || !host) return;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);
  const svgEl = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const txt = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  const P = (p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;

  const svg = svgEl('svg', { viewBox: '0 0 400 400', class: 'dl-svg', role: 'img', 'aria-labelledby': 'dl-svg-t' }, host);
  const title = svgEl('title', { id: 'dl-svg-t' }, svg);
  const scene = svgEl('g', { id: 'dl-scene' }, svg);
  const overlay = svgEl('g', { class: 'dl-ref' }, svg);
  const ink = svgEl('g', { class: 'dl-ink' }, svg);
  const out = $('dl-out'), prompt = $('dl-prompt'), answers = $('dl-answers');
  const btnCheck = $('dl-check'), btnNext = $('dl-next');
  const loupe = $('dl-loupe');

  let drill = 'klein', seed = 1, sc = null, lines = [], tapOrder = [], state = 'draw';
  const NEED_LINES = { klein: 1, ahl: 1, cobb: 2, baumann: 2, shenton: 0, critoe: 0 };

  // ---------- handles: two per line, draggable by pointer or keyboard ----------
  function makeLine(a, b, idx) {
    const line = { a: { ...a }, b: { ...b } };
    const seg = svgEl('line', { class: 'dl-seg' }, ink);
    const mk = (key, label) => {
      const h = svgEl('circle', { r: 11, class: 'dl-h', tabindex: 0, role: 'slider', 'aria-label': `${label}, line ${idx + 1}. Arrow keys move it; hold Shift for larger steps.`, 'aria-valuetext': '' }, ink);
      const sync = () => { h.setAttribute('cx', line[key].x); h.setAttribute('cy', line[key].y); h.setAttribute('aria-valuetext', `x ${Math.round(line[key].x)}, y ${Math.round(line[key].y)}`); draw(); };
      h.addEventListener('pointerdown', (e) => { if (state !== 'draw') return; h.setPointerCapture(e.pointerId); h.dataset.drag = '1'; h.dataset.touch = e.pointerType === 'touch' ? '1' : ''; });
      h.addEventListener('pointermove', (e) => { if (!h.dataset.drag) return; const p = toSvg(e); line[key] = clamp(p); sync(); showLoupe(e, line[key], h.dataset.touch); });
      const end = () => { delete h.dataset.drag; hideLoupe(); };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
      h.addEventListener('keydown', (e) => {
        if (state !== 'draw') return;
        const step = e.shiftKey ? 5 : 1, m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (!m) return; e.preventDefault(); line[key] = clamp({ x: line[key].x + m[0], y: line[key].y + m[1] }); sync();
      });
      return sync;
    };
    const draw = () => { seg.setAttribute('x1', line.a.x); seg.setAttribute('y1', line.a.y); seg.setAttribute('x2', line.b.x); seg.setAttribute('y2', line.b.y); };
    const s1 = mk('a', 'Start point'), s2 = mk('b', 'End point'); s1(); s2();
    return line;
  }
  const clamp = (p) => ({ x: Math.max(4, Math.min(396, p.x)), y: Math.max(4, Math.min(396, p.y)) });
  function toSvg(e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM().inverse(); const q = pt.matrixTransform(m); return { x: q.x, y: q.y }; }

  // 2x loupe, 40 px above the fingertip, for touch drags only
  function showLoupe(e, p, touch) {
    if (!touch || !loupe) return;
    const r = host.getBoundingClientRect();
    loupe.hidden = false;
    loupe.style.left = `${e.clientX - r.left - 50}px`; loupe.style.top = `${e.clientY - r.top - 140}px`;
    loupe.querySelector('svg').setAttribute('viewBox', `${p.x - 25} ${p.y - 25} 50 50`);
  }
  function hideLoupe() { if (loupe) loupe.hidden = true; }
  if (loupe) { const ls = svgEl('svg', { viewBox: '0 0 50 50', 'aria-hidden': 'true' }, loupe); svgEl('use', { href: '#dl-scene' }, ls); svgEl('use', { href: '#dl-inkref' }, ls); }
  ink.id = 'dl-inkref';

  // ---------- figures (original schematics, not radiographs) ----------
  const fig = {
    klein() {
      const [a, b] = sc.ref, e = sc.epiphysis, u = { x: (b.x - a.x) / 170, y: (b.y - a.y) / 170 }, n = { x: -u.y, y: u.x };
      svgEl('path', { class: 'dl-soft', d: `M ${e.c.x - 70} ${e.c.y - 75} A 78 78 0 0 1 ${e.c.x + 62} ${e.c.y - 40}` }, scene); // acetabular roof
      const neck = [a, b, { x: b.x + 40 * n.x, y: b.y + 40 * n.y }, { x: b.x + 40 * n.x + 60 * n.x - 20 * u.x, y: 396 }, { x: b.x - 40 * u.x, y: 396 }, { x: a.x + 70 * n.x, y: a.y + 70 * n.y }];
      svgEl('polygon', { class: 'dl-bone', points: neck.map(P).join(' ') }, scene);
      svgEl('circle', { class: 'dl-bone dl-epi', cx: e.c.x, cy: e.c.y, r: e.r }, scene);
      svgEl('text', { class: 'dl-lab', x: 12, y: 24 }, scene).textContent = 'AP, right hip. MEDIAL \u2190  \u2192 LATERAL';
      return 'Schematic AP view of a hip. Draw Klein\u2019s line along the superior border of the femoral neck, then say whether it meets the epiphysis.';
    },
    ahl() {
      const [a, b] = sc.ref, u = { x: (b.x - a.x) / 190, y: (b.y - a.y) / 190 }, n = { x: -u.y, y: u.x }, c = sc.capitellum;
      const shaft = [a, b, { x: b.x - 46 * n.x, y: b.y - 46 * n.y }, { x: a.x - 46 * n.x, y: a.y - 46 * n.y }];
      svgEl('polygon', { class: 'dl-bone', points: shaft.map(P).join(' ') }, scene);
      svgEl('ellipse', { class: 'dl-soft', cx: b.x - 20, cy: b.y + 50, rx: 62, ry: 48 }, scene); // distal humerus cartilage
      svgEl('circle', { class: 'dl-bone dl-epi', cx: c.c.x, cy: c.c.y, r: c.r }, scene);
      svgEl('rect', { class: 'dl-bone', x: c.c.x + 30, y: c.c.y + 20, width: 150, height: 34, rx: 10 }, scene); // forearm forward
      svgEl('text', { class: 'dl-lab', x: 12, y: 24 }, scene).textContent = 'True lateral, elbow at 90\u00b0. POSTERIOR \u2190  \u2192 ANTERIOR';
      return 'Schematic lateral view of an elbow. Draw the anterior humeral line along the anterior cortex, then say where it crosses the capitellum.';
    },
    cobb() {
      for (const v of sc.vertebrae) svgEl('rect', { class: 'dl-bone', x: v.x - 28, y: v.y - 12, width: 56, height: 24, rx: 4, transform: `rotate(${v.tilt.toFixed(2)} ${v.x.toFixed(1)} ${v.y.toFixed(1)})` }, scene);
      svgEl('text', { class: 'dl-lab', x: 12, y: 24 }, scene).textContent = 'Standing PA, schematic spine';
      return 'Schematic spine. Find the most tilted vertebrae at each end of the curve. Draw one line along the upper endplate of the top one and one along the lower endplate of the bottom one.';
    },
    baumann() {
      const [s1, s2] = sc.shaft, v = { x: s2.x - s1.x, y: s2.y - s1.y }, L = Math.hypot(v.x, v.y), n = { x: -v.y / L, y: v.x / L };
      const band = [{ x: s1.x + 24 * n.x, y: s1.y + 24 * n.y }, { x: s2.x + 24 * n.x, y: s2.y + 24 * n.y }, { x: s2.x - 24 * n.x, y: s2.y - 24 * n.y }, { x: s1.x - 24 * n.x, y: s1.y - 24 * n.y }];
      svgEl('polygon', { class: 'dl-bone', points: band.map(P).join(' ') }, scene);
      const [p1, p2] = sc.physis; const pm = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      svgEl('path', { class: 'dl-bone', d: `M ${P(s2)} L ${P(p1)} L ${P(p2)} Z` }, scene); // metaphysis flare
      svgEl('ellipse', { class: 'dl-bone dl-epi', cx: pm.x + 8, cy: pm.y + 22, rx: 34, ry: 18 }, scene); // capitellum below the physis
      svgEl('line', { class: 'dl-physis', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y }, scene);
      svgEl('text', { class: 'dl-lab', x: 12, y: 24 }, scene).textContent = 'AP, elbow. MEDIAL \u2190  \u2192 LATERAL';
      return 'Schematic AP view of an elbow. Draw the long axis of the humeral shaft, then a line along the lateral condylar physis.';
    },
    shenton() {
      const s = sc.shift;
      svgEl('ellipse', { class: 'dl-soft', cx: 150, cy: 260, rx: 46, ry: 34 }, scene); // obturator foramen
      svgEl('path', { class: 'dl-bone', d: 'M 40 120 Q 150 70 230 150 L 226 210 Q 200 230 196 262 L 104 262 Q 90 200 40 190 Z' }, scene); // hemipelvis
      const dx = s * 0.6, dy = -s;
      svgEl('path', { class: 'dl-bone', transform: `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`, d: 'M 236 176 m 0 0 a 34 34 0 1 1 0.1 0 Z M 250 200 L 300 240 L 330 396 L 270 396 L 262 290 Q 230 250 206 226 Z' }, scene);
      svgEl('path', { class: 'dl-arc', d: 'M 120 228 Q 160 214 196 226' }, scene);
      svgEl('path', { class: 'dl-arc', transform: `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`, d: 'M 196 226 Q 232 240 262 290' }, scene);
      svgEl('text', { class: 'dl-lab', x: 12, y: 24 }, scene).textContent = 'AP, right hip. MEDIAL \u2190  \u2192 LATERAL';
      return 'Schematic AP view of a hip with the two halves of Shenton\u2019s line drawn in. Is the arc intact or broken?';
    },
    critoe() {
      const centres = { capitellum: [250, 250, 22], radialHead: [262, 318, 14], medialEpicondyle: [112, 214, 14], trochlea: [176, 262, 16], olecranon: [196, 196, 15], lateralEpicondyle: [292, 214, 10] };
      svgEl('path', { class: 'dl-soft', d: 'M 140 20 L 140 170 Q 100 210 110 236 Q 200 300 300 236 Q 300 200 262 170 L 262 20 Z' }, scene);
      svgEl('rect', { class: 'dl-soft', x: 234, y: 300, width: 56, height: 96, rx: 10 }, scene);
      svgEl('rect', { class: 'dl-soft', x: 150, y: 290, width: 66, height: 106, rx: 10 }, scene);
      for (const [k, [x, y, r]] of Object.entries(centres)) {
        const g = svgEl('g', { class: 'dl-tap', tabindex: 0, role: 'button', 'aria-label': NAMES[k] }, scene);
        svgEl('circle', { class: 'dl-bone dl-epi', cx: x, cy: y, r }, g);
        const t = svgEl('text', { class: 'dl-num', x, y: y + 5 }, g);
        const pick = () => { if (state !== 'draw' || tapOrder.includes(k)) return; tapOrder.push(k); t.textContent = String(tapOrder.length); g.classList.add('on'); if (tapOrder.length === 6) check(); };
        g.addEventListener('click', pick); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      }
      svgEl('text', { class: 'dl-lab', x: 12, y: 24 }, scene).textContent = 'AP, right elbow. All six centres drawn';
      return 'Schematic AP view of an elbow with all six ossification centres shown. Tap them in the order they appear during childhood.';
    },
  };
  const NAMES = { capitellum: 'Capitellum', radialHead: 'Radial head', medialEpicondyle: 'Medial (internal) epicondyle', trochlea: 'Trochlea', olecranon: 'Olecranon', lateralEpicondyle: 'Lateral (external) epicondyle' };

  // ---------- round lifecycle ----------
  function start() {
    scene.replaceChildren(); overlay.replaceChildren(); ink.replaceChildren(); answers.replaceChildren(); out.replaceChildren();
    lines = []; tapOrder = []; state = 'draw';
    sc = drill === 'critoe' ? { id: 'critoe' } : D[drill](seed);
    const p = fig[drill](); prompt.textContent = p; title.textContent = p;
    for (let i = 0; i < NEED_LINES[drill]; i++) lines.push(makeLine({ x: 40, y: 330 - i * 40 }, { x: 140, y: 330 - i * 40 }, i));
    btnCheck.hidden = drill === 'critoe' || drill === 'shenton'; btnCheck.disabled = false; btnNext.hidden = true;
    if (drill === 'shenton') choices(['intact', 'broken'], (a) => reveal(a));
    document.querySelectorAll('[data-drill]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.drill === drill)));
  }
  function choices(opts, cb) {
    answers.replaceChildren();
    for (const o of opts) { const b = txt('button', LABEL[o] || o, 'dl-btn alt'); b.type = 'button'; b.addEventListener('click', () => { answers.querySelectorAll('button').forEach((x) => (x.disabled = true)); cb(o); }); answers.append(b); }
  }
  const LABEL = { intersects: 'It meets the epiphysis', misses: 'It misses', anterior: 'Anterior third', middle: 'Middle third', posterior: 'Posterior third', intact: 'Intact', broken: 'Broken' };
  const refLine = ([p, q], cls = 'dl-refline') => { const v = { x: q.x - p.x, y: q.y - p.y }; svgEl('line', { class: cls, x1: p.x - v.x * 0.6, y1: p.y - v.y * 0.6, x2: q.x + v.x * 0.6, y2: q.y + v.y * 0.6 }, overlay); };
  const said = (...ps) => out.replaceChildren(...ps.map((p) => txt('p', p)));

  function check() {
    state = 'done'; btnCheck.disabled = true;
    const L = lines.map((l) => [l.a, l.b]);
    if (drill === 'klein' || drill === 'ahl') {
      const r = D.scoreLine(L[0], sc.ref); refLine(sc.ref);
      said(`${r.pass ? 'Line within tolerance.' : 'Line outside tolerance.'} Angle off by ${r.angleError}\u00b0, ${r.offset} units from the reference.`, 'Dashed teal: the reference line.');
      choices(drill === 'klein' ? ['intersects', 'misses'] : ['anterior', 'middle', 'posterior', 'misses'], (a) => reveal(a));
    } else if (drill === 'cobb') {
      const r = D.scoreCobb(L, sc); refLine(sc.refTop); refLine(sc.refBottom);
      said(`Your angle ${r.measured}\u00b0; reference ${r.reference}\u00b0; difference ${r.error}\u00b0. ${r.pass ? 'Within' : 'Outside'} 5\u00b0.`, 'Morrissy found 95% limits of about 5\u00b0 for one observer re-measuring the same film after choosing the end vertebrae, and about 7\u00b0 between observers.');
      next();
    } else if (drill === 'baumann') {
      const a1 = D.scoreLine(L[0], sc.shaft), a2 = D.scoreLine(L[1], sc.physis); refLine(sc.shaft); refLine(sc.physis);
      const mine = Math.round(D.angleBetween(L[0], L[1]) * 10) / 10;
      said(`Shaft line off by ${a1.angleError}\u00b0; physis line off by ${a2.angleError}\u00b0. Your Baumann angle ${mine}\u00b0; reference ${sc.baumann}\u00b0.`,
        `Williamson measured a mean of 72\u00b0 (SD 4\u00b0) in 114 normal elbows; 95% lay between 64\u00b0 and 81\u00b0. This schematic is ${sc.within95 ? 'inside' : 'outside'} that range.`);
      next();
    } else if (drill === 'critoe') {
      const r = D.scoreCritoe(tapOrder);
      said(r.pass ? 'Correct order.' : 'Not the usual order: capitellum, radial head, medial epicondyle, trochlea and olecranon (either order), lateral epicondyle.',
        r.medialBeforeTrochlea ? 'You put the medial epicondyle before the trochlea, which is the safety rule.' : 'Medial epicondyle comes before trochlea. A trochlea with no medial epicondyle in place suggests an avulsed, possibly trapped, epicondyle.');
      next();
    }
  }
  function reveal(a) {
    if (drill === 'shenton') { state = 'done'; svgEl('path', { class: 'dl-refline', d: 'M 120 228 Q 160 214 196 226 Q 232 240 262 290' }, overlay); }
    const right = a === sc.answer;
    out.append(txt('p', `${right ? 'Right' : 'Not quite'}: ${(LABEL[sc.answer] || sc.answer).toLowerCase()}.`));
    if (drill === 'klein') out.append(txt('p', 'In Green\u2019s study the classic sign caught only 40.3% of slips; measuring the width of epiphysis beyond the line on both sides raised sensitivity to 79%.'));
    if (drill === 'ahl') out.append(txt('p', 'In Herman\u2019s 60 normal elbows, under age 4 the line passed nearly equally through the anterior or middle third; from 4 to 9 it passed through the middle third in 62%.'));
    if (drill === 'shenton') out.append(txt('p', 'A broken arc supports subluxation or dislocation, but a rotated pelvis can break it too. Dashed teal: the smooth arc.'));
    next();
  }
  function next() { btnNext.hidden = false; btnNext.focus(); }

  btnCheck.addEventListener('click', check);
  btnNext.addEventListener('click', () => { seed += 1; start(); });
  document.querySelectorAll('[data-drill]').forEach((b) => b.addEventListener('click', () => { drill = b.dataset.drill; seed = 1 + Math.floor(Math.random() * 100000); start(); }));

  // sources, from drills.js so page and code cite the same records
  document.querySelectorAll('.dl-src').forEach((ol) => ol.dataset.src.split(' ').forEach((k) => {
    const s = D.SOURCES[k]; if (!s) return; const li = txt('li', s.cite + ' ');
    if (s.pmid) { const a = txt('a', `PMID ${s.pmid}`); a.href = `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/`; a.rel = 'noopener'; li.append(a); }
    if (s.doi) { if (s.pmid) li.append(' \u00b7 '); const a = txt('a', `doi:${s.doi}`); a.href = `https://doi.org/${s.doi}`; a.rel = 'noopener'; li.append(a); }
    if (s.href) { const a = txt('a', 'Atlas page'); a.href = s.href; li.append(a); }
    if (s.via) li.append(` (cited on ${s.via})`);
    ol.append(li);
  }));
  start();
})();
