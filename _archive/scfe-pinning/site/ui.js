'use strict';
// OrthoSG SCFE pinning simulator page. Draws two simulated fluoroscopy views of real bone shapes and a rotating screening view
// (film.js works out the pictures; pinning.js holds the geometry that is scored). If the bones cannot load, a line drawing is used.
// Two modes: Learn (views follow the wire, with a step guide) and Test (views show only the last image taken; images,
// wire passes and time are counted). Inputs are integer sliders only. Nothing is stored or sent. DRAFT FOR CLINICIAN REVIEW.
(function () {
  const P = window.OSG_PIN; if (!P) return;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const fix = (n) => (Math.round(n * 10) / 10).toString();

  const S = { seed: 1, band: 'random', cas: P.makeCase(1, 'random'), apY: -15, apDeg: 0, latZ: 20, latDeg: 0, depth: 40, rot: 0, showIdeal: false, checked: false, mode: 'learn', arc: null };
  const SLIDERS = ['apY', 'apDeg', 'latZ', 'latDeg', 'depth', 'rot'];
  const WIRE_KEYS = ['apY', 'apDeg', 'latZ', 'latDeg', 'depth'];
  const UNITS = { apY: 'mm', apDeg: 'deg', latZ: 'mm', latDeg: 'deg', depth: 'mm', rot: 'deg' };
  const TEST_BUTTONS = ['pn-shot-ap', 'pn-shot-lat', 'pn-shot-arc', 'pn-check'];
  // a Test attempt starts with the aim at the page defaults and the wire back at the neck base
  const START = { apY: -15, apDeg: 0, latZ: 20, latDeg: 0, depth: P.PASS_DEPTH, rot: 0 };
  // the Test attempt in progress: images taken, wire-pass tally, start and end time, last image of each view, done once checked
  let T = null;
  // this session's Test attempts, in memory only, unless the learner ticks "Keep my progress on this device" (keep.js)
  const KEEP = window.OSGKeep;
  const history = (() => {
    const t = KEEP ? KEEP.load('pinning-history') : null, out = [];
    if (!Array.isArray(t)) return out;
    for (const r of t.slice(-200)) {
      if (!r || typeof r !== 'object') continue;
      const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);
      const row = { seed: num(r.seed), slip: num(r.slip), images: num(r.images), passes: num(r.passes), ms: num(r.ms) };
      if (Object.values(row).some((v) => v === null)) continue;
      for (const c of P.CRITERIA) row[c.key] = r[c.key] === true;
      row.time = P.formatTime(row.ms);
      out.push(row);
    }
    return out;
  })();
  const keepHistory = () => { if (KEEP) KEEP.save('pinning-history', history.slice(-200)); };
  let sayTimer = 0, clock = 0;

  const HELP = {
    learn: 'Learn: the views follow the wire as you move it, and the step guide ticks each step when the page\u2019s scoring says it is met.',
    test: `Test: the views show only the last image you took. Images, wire passes and time are counted. A wire pass is counted when the wire first goes past the neck base, and again when you change the aim with the wire more than ${P.PASS_DEPTH} mm past the neck base, because the wire has to be withdrawn and passed again. Aim changes in a row count as one pass until you take an image or move the wire. Changing the aim with the wire back at ${P.PASS_DEPTH} mm is free, but advancing it again counts a new pass. No published target is used for images, passes or time; compare with your own previous attempts.`,
  };

  // view basis: 'ap' (x, y), 'lat' (x, z), or a beam rotation in degrees (x, y cos r - z sin r)
  function proj(p, view) {
    if (view === 'ap') return [p.x, -p.y];
    if (view === 'lat') return [p.x, -p.z];
    const r = (view * Math.PI) / 180; return [p.x, -(p.y * Math.cos(r) - p.z * Math.sin(r))];
  }
  const pt = (p, view) => proj(p, view).map(fix).join(',');
  const settings = (o) => ({ apY: o.apY, apDeg: o.apDeg, latZ: o.latZ, latDeg: o.latDeg, depth: o.depth });

  // image-intensifier look: circular field of view, greyscale bone with a brighter cortical rim, grain and slight blur
  // (shared defs in the page's hidden #pn-defs svg). The femur outline and acetabular roof are decorative and schematic.
  const FOV = { cx: 10, cy: 0, r: 54 };
  const sc2 = (q) => [q.u, -q.w];                 // view coordinates (w up) to SVG (y down)
  const pts = (list) => list.map((q) => sc2(q).map(fix).join(',')).join(' ');
  function fovFrame(svg) {
    el('rect', { x: -48, y: -56, width: 116, height: 112, class: 'pn-bg' }, svg);
    const g = el('g', { 'clip-path': 'url(#pn-fov)' }, svg);
    el('circle', { cx: FOV.cx, cy: FOV.cy, r: FOV.r, class: 'pn-field' }, g);
    return g;
  }
  function fovRing(svg) { el('circle', { cx: FOV.cx, cy: FOV.cy, r: FOV.r, class: 'pn-ring' }, svg); }
  function arcPath(r, from, to) {
    const p = (d) => { const t = (d * Math.PI) / 180; return `${fix(r * Math.cos(t))},${fix(-r * Math.sin(t))}`; };
    return `M${p(from)} A${r},${r} 0 ${to - from > 180 ? 1 : 0} 0 ${p(to)}`;
  }
  // simulated views of real bone, worked out once for each slip and beam angle and kept
  let bones = null; const films = new Map();
  function film(view) {
    const beam = view === 'ap' ? 0 : view === 'lat' ? -90 : view, key = `${S.cas.slip}|${view}`; // the lateral is shown with the front of the hip uppermost
    if (films.has(key)) return films.get(key);
    const v = window.OSG_PINFILM.view(bones, { neckAxis: P.neckAxis, slip: S.cas.slip, beam, socket: view === 'ap' });
    const c = document.createElement('canvas'); c.width = v.W; c.height = v.H;
    const x = c.getContext('2d'), d = x.createImageData(v.W, v.H);
    for (let i = 0; i < v.alpha.length; i++) { d.data[i * 4] = 222; d.data[i * 4 + 1] = 227; d.data[i * 4 + 2] = 232; d.data[i * 4 + 3] = Math.round(255 * v.alpha[i]); }
    x.putImageData(d, 0, 0);
    if (films.size > 120) films.clear();
    const url = c.toDataURL(); films.set(key, url); return url;
  }

  /** the schematic femur (neck, shaft, trochanters) as one silhouette with a cortical rim: shapes drawn once with a
   *  bright stroke and again on top without, so only the outer edge of the union keeps its rim */
  function femur(g, view) {
    const o = P.femurOutline(S.cas.slip, view);
    const [bx, by] = sc2(o.base), len = Math.hypot(bx, by) || 1, nx = -by / len * o.neckR, ny = bx / len * o.neckR;
    const shapes = (cls) => {
      const s = el('g', { class: cls }, g);
      el('polygon', { points: [[nx, ny], [bx + nx, by + ny], [bx - nx, by - ny], [-nx, -ny]].map((q) => q.map(fix).join(',')).join(' ') }, s);
      el('circle', { cx: fix(bx), cy: fix(by), r: 13 }, s);
      el('polygon', { points: pts(o.shaft) }, s);
      for (const e of [o.gt, o.lt]) if (e) { const [cx, cy] = sc2(e.c); el('ellipse', { cx: fix(cx), cy: fix(cy), rx: e.rx, ry: e.ry, transform: `rotate(${fix(-e.tilt)} ${fix(cx)} ${fix(cy)})` }, s); }
    };
    el('path', { d: arcPath(o.roof.r, o.roof.from, o.roof.to), class: 'pn-roof' }, g);
    shapes('pn-cortex'); shapes('pn-bone');
  }

  /** draw one view. `set` holds the wire settings and depth to show, or is null for an empty image; `ideal` overlays the centre-centre wire */
  function draw(svg, view, label, set, ideal) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.parentNode.classList.toggle('pn-off', !set);
    if (!set) {
      el('rect', { x: -48, y: -56, width: 116, height: 112, class: 'pn-bg' }, svg); fovRing(svg);
      const e = el('text', { x: 10, y: 2, class: 'pn-empty', 'text-anchor': 'middle' }, svg); e.textContent = 'No image yet';
      const t = el('text', { x: -46, y: -50, class: 'pn-label' }, svg); t.textContent = label;
      return;
    }
    const g = fovFrame(svg);
    const anat = el('g', { filter: 'url(#pn-soft)' }, g);
    if (bones) { el('image', { x: -48, y: -56, width: 116, height: 112, href: film(view) }, anat); el('circle', { cx: 0, cy: 0, r: P.R, class: 'pn-joint' }, g); }
    else { femur(anat, view); el('circle', { cx: 0, cy: 0, r: P.R, class: 'pn-head' }, anat); }
    el('polyline', { points: P.physisRim(S.cas.slip).concat([P.physisRim(S.cas.slip)[0]]).map((q) => pt(q, view)).join(' '), class: 'pn-physis' }, g);
    el('rect', { x: -48, y: -56, width: 116, height: 112, class: 'pn-grain', filter: 'url(#pn-grain)' }, g);
    if (ideal) {
      const i = P.idealSettings(S.cas.slip), w = P.wire(i);
      const t = { x: w.entry.x + w.dir.x * i.depth, y: w.entry.y + w.dir.y * i.depth, z: w.entry.z + w.dir.z * i.depth };
      const c = { x1: fix(proj(w.entry, view)[0]), y1: fix(proj(w.entry, view)[1]), x2: fix(proj(t, view)[0]), y2: fix(proj(t, view)[1]) };
      el('line', { ...c, class: 'pn-halo' }, g); el('line', { ...c, class: 'pn-ideal' }, g);
    }
    const w = P.wire(set), back = { x: w.entry.x - w.dir.x * 16, y: w.entry.y - w.dir.y * 16, z: w.entry.z - w.dir.z * 16 };
    const tip = { x: w.entry.x + w.dir.x * set.depth, y: w.entry.y + w.dir.y * set.depth, z: w.entry.z + w.dir.z * set.depth };
    const [bx, by] = proj(back, view), [tx, ty] = proj(tip, view);
    const wl = { x1: fix(bx), y1: fix(by), x2: fix(tx), y2: fix(ty) };
    el('line', { ...wl, class: 'pn-halo' }, g); el('line', { ...wl, class: 'pn-wire' }, g);
    const inside = typeof view === 'number' ? P.looksInside(tip, view) : P.looksInside(tip, view === 'ap' ? 0 : 90);
    el('circle', { cx: fix(tx), cy: fix(ty), r: 1.9, class: inside ? 'pn-tip' : 'pn-tip out' }, g);
    fovRing(svg);
    const t = el('text', { x: -46, y: -50, class: 'pn-label' }, svg); t.textContent = label;
    const m = el('text', { x: 64, y: -50, class: 'pn-label', 'text-anchor': 'end' }, svg); m.textContent = view === 'lat' ? 'anterior ↑' : 'lateral →';
    const sch = el('text', { x: -46, y: 53, class: 'pn-tag' }, svg); sch.textContent = bones ? 'simulated' : 'schematic';
  }

  const describe = (set, view) => P.describeImage(P.wire(set), set.depth, view);
  function arcRead(set, rot) {
    if (!set) return 'No image at this angle yet.';
    const sc = P.score(P.wire(set), set.depth, S.cas.slip);
    if (!sc.penetrated) return 'Tip is inside the bone.';
    return P.looksInside(sc.tip, rot) ? 'At this angle the tip looks inside the head.' : 'At this angle the tip is seen outside the head.';
  }

  function render() {
    for (const k of SLIDERS) { $('pn-' + k + '-v').textContent = S[k]; $('pn-' + k).setAttribute('aria-valuetext', P.sayNumber(S[k], UNITS[k])); }
    const caseTxt = `Slip angle ${S.cas.slip}° (${S.cas.grade}, case ${S.seed})`;
    if ($('pn-case').textContent !== caseTxt) $('pn-case').textContent = caseTxt;   // live region: announce only a new case
    const live = settings(S), test = S.mode === 'test';
    const sc = P.score(P.wire(S), S.depth, S.cas.slip);
    let apSet = live, latSet = live, arcSet = live, arcRot = S.rot, ideal = S.showIdeal, sfx = '';
    if (test && !T.done) { apSet = T.snap.ap; latSet = T.snap.lat; arcSet = T.snap.arc; arcRot = T.snap.arc ? T.snap.arc.rot : S.rot; ideal = false; }
    else if (test) { ideal = true; sfx = ' (after check)'; }   // the reveal: final placement with the centre-centre wire
    draw($('pn-ap'), 'ap', 'AP' + sfx, apSet, ideal);
    draw($('pn-lat'), 'lat', 'Lateral' + sfx, latSet, ideal);
    draw($('pn-arc'), arcRot, `Beam ${arcRot}°`, arcSet, false);
    $('pn-ap').setAttribute('aria-label', apSet ? describe(apSet, 'ap') : 'AP view: no image yet.');
    $('pn-lat').setAttribute('aria-label', latSet ? describe(latSet, 'lat') : 'Lateral view: no image yet.');
    $('pn-arc').setAttribute('aria-label', arcSet ? describe(arcSet, arcRot) : 'Screening view: no image yet.');
    $('pn-arc-read').textContent = arcRead(arcSet, arcRot);
    if (test) renderTest(); else { renderGuide(sc); if (S.checked) report(sc); else $('pn-out').textContent = ''; }
    const detail = { S: { ...S }, sc }; window.__osgPinLast = detail;
    document.dispatchEvent(new CustomEvent('osg-pin-change', { detail }));
  }

  function renderGuide(sc) {
    const g = P.guideSteps(sc, { arc: S.arc, checked: S.checked });
    const n = g.done.length;
    $('pn-guide-prog').textContent = g.current < n ? `Step ${g.current + 1} of ${n}. ${g.count} of ${n} done.` : `All ${n} steps done.`;
    $('pn-guide-bar').value = g.count;
    [...$('pn-steps').children].forEach((li, i) => {
      li.classList.toggle('done', g.done[i]); li.classList.toggle('now', i === g.current);
      if (i === g.current) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      li.querySelector('.pn-tick').textContent = g.done[i] ? '✓' : String(i + 1);
      li.querySelector('.pn-state').textContent = g.done[i] ? '(done)' : '(not done yet)';
    });
  }

  function renderTest() {
    $('pn-images').textContent = T.images;
    $('pn-passes').textContent = T.pass.passes;
    $('pn-time').textContent = P.formatTime((T.done ? T.end : Date.now()) - T.start);
    for (const k of SLIDERS) $('pn-' + k).disabled = T.done;
    for (const id of TEST_BUTTONS) $(id).disabled = T.done;
    $('pn-retry').hidden = !T.done;
  }

  function line(list, ok, text) { const li = document.createElement('li'); li.className = ok ? 'ok' : 'no'; li.textContent = (ok ? '✓ ' : '✗ ') + text; list.appendChild(li); }
  function report(sc) {
    const out = $('pn-out'); out.textContent = '';
    const ul = document.createElement('ul'); out.appendChild(ul);
    line(ul, sc.apCentre, `AP: wire passes ${sc.apOff} mm from the head centre (centre zone ${fix(P.TOL.centre)} mm).`);
    line(ul, sc.latCentre, `Lateral: wire passes ${sc.latOff} mm from the head centre (centre zone ${fix(P.TOL.centre)} mm).`);
    if (sc.penetrated) line(ul, false, `Tip is ${fix(-sc.gap)} mm through the articular surface.` + (sc.hiddenOnStandardViews ? ` It looks inside the head on both AP and lateral; it is seen outside only with the beam at ${sc.revealedAt[0]}° to ${sc.revealedAt[sc.revealedAt.length - 1]}°.` : ''));
    else if (!sc.crossesPhysis) line(ul, false, 'Tip has not crossed the physis yet.');
    else line(ul, sc.tipOk, `Tip is ${sc.gap} mm short of the articular surface (pass ${P.TOL.tipMin} to ${P.TOL.tipMax} mm; the technique paper describes about 3 mm, this page asks for at least 5).`);
    const p = document.createElement('p'); p.className = 'pn-angle';
    p.textContent = `Angle between the wire and the perpendicular to the physis: ${sc.angleToPhysisNormal}°. Shown for discussion, not scored.`;
    out.appendChild(p);
    return out;
  }

  /** Test: the summary card after Check placement */
  function summary(sc, row) {
    const out = report(sc);
    const h = document.createElement('h3'); h.className = 'pn-sum-h';
    h.textContent = row.all ? 'Placement passed every check' : 'Placement did not pass every check';
    out.insertBefore(h, out.firstChild);
    const dl = document.createElement('dl'); dl.className = 'pn-sum';
    for (const [k, v] of [['Images used', row.images], ['Wire passes', row.passes], ['Time to check', row.time]]) {
      const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = String(v); dl.append(dt, dd);
    }
    out.appendChild(dl);
    const cmp = P.compareToIdeal(settings(S), S.cas.slip);
    const ch = document.createElement('h4'); ch.className = 'pn-cmp-h'; ch.textContent = 'Your wire and the centre-centre wire';
    const cl = document.createElement('ul'); cl.className = 'pn-cmp';
    for (const v of [cmp.ap, cmp.lat]) { const li = document.createElement('li'); li.textContent = v.text; cl.appendChild(li); }
    out.append(ch, cl);
    const n = document.createElement('p'); n.className = 'pn-note';
    n.textContent = 'The dashed gold line on the AP and lateral views is the centre-centre wire. No published target is used for images, passes or time; compare with your own previous attempts below.';
    out.appendChild(n);
  }

  // the keep-on-this-device box sits under the attempts table
  const histNote = document.querySelector('#pn-hist .pn-note');
  if (KEEP && histNote) KEEP.toggle(histNote.parentNode, (on) => { if (on) keepHistory(); });
  if (history.length) renderHistory();

  function renderHistory() {
    const tb = $('pn-hist-b'); tb.textContent = '';
    history.forEach((r, i) => {
      const tr = document.createElement('tr');
      const cells = [String(i + 1), `${r.seed} (slip ${r.slip}°)`, ...P.CRITERIA.map((c) => (r[c.key] ? 'Pass' : 'Fail')), String(r.images), String(r.passes), r.time];
      cells.forEach((c, j) => {
        const td = document.createElement(j === 0 ? 'th' : 'td'); if (j === 0) td.scope = 'row';
        td.textContent = c; if (c === 'Pass' || c === 'Fail') td.className = c === 'Pass' ? 'ok' : 'no';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    $('pn-hist').hidden = history.length === 0;
  }

  // screen-reader descriptions: a visually hidden live region; debounced in Learn, once per image in Test
  function say(text) { $('pn-sr').textContent = text; }
  function sayLater(kind) {
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { const set = settings(S); say(kind === 'rot' ? describe(set, S.rot) : `${describe(set, 'ap')} ${describe(set, 'lat')}`); }, 600);
  }

  function setSliders(vals) { for (const k in vals) { S[k] = vals[k]; $('pn-' + k).value = String(vals[k]); } }
  function startAttempt() {
    setSliders(START);
    S.checked = false; S.showIdeal = false; S.arc = null; $('pn-ideal').setAttribute('aria-pressed', 'false');
    T = { images: 0, pass: P.passStart(S.depth), start: Date.now(), end: 0, snap: { ap: null, lat: null, arc: null }, done: false };
    $('pn-out').textContent = '';
    clearInterval(clock); clock = setInterval(() => { if (T && !T.done) $('pn-time').textContent = P.formatTime(Date.now() - T.start); }, 1000);
  }
  function setMode(mode) {
    if (mode === S.mode) return;
    S.mode = mode;
    $('pn').dataset.mode = mode;
    $('pn-mode-learn').setAttribute('aria-pressed', String(mode === 'learn'));
    $('pn-mode-test').setAttribute('aria-pressed', String(mode === 'test'));
    $('pn-mode-help').textContent = HELP[mode];
    if (mode === 'test') startAttempt();
    else {   // leaving Test abandons the attempt in progress; finished attempts stay in the history
      clearInterval(clock); T = null; S.checked = false; S.arc = null;
      for (const k of SLIDERS) $('pn-' + k).disabled = false;
      for (const id of TEST_BUTTONS) $(id).disabled = false;
      $('pn-retry').hidden = true;
    }
    render();
  }
  function shoot(view) {
    if (!T || T.done) return;
    T.images += 1; T.pass = P.passStep(T.pass, { type: 'image' });
    const set = settings(S);
    if (view === 'arc') T.snap.arc = { ...set, rot: S.rot }; else T.snap[view] = set;
    render();
    say(`Image ${T.images} taken. ${describe(set, view === 'arc' ? S.rot : view)}`);
  }
  function check() {
    const sc = P.score(P.wire(S), S.depth, S.cas.slip);
    if (S.mode === 'learn') { S.checked = true; render(); return; }
    if (!T || T.done) return;
    T.done = true; T.end = Date.now(); clearInterval(clock);
    const row = P.attemptSummary({ cas: S.cas, sc, images: T.images, passes: T.pass.passes, ms: T.end - T.start });
    history.push(row); keepHistory();
    render(); summary(sc, row); renderHistory();
    $('pn-out').focus();
  }

  function sources() {
    const ol = $('pn-src');
    for (const k of Object.keys(P.SOURCES)) {
      const s = P.SOURCES[k], li = document.createElement('li');
      li.appendChild(document.createTextNode(s.cite + ' '));
      const a = document.createElement('a'); a.href = 'https://doi.org/' + s.doi; a.rel = 'noopener'; a.textContent = 'doi:' + s.doi; li.appendChild(a);
      li.appendChild(document.createTextNode(` PMID ${s.pmid}. ${s.fact}`));
      ol.appendChild(li);
    }
  }

  function init() {
    for (const k of SLIDERS) $('pn-' + k).addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10), from = S[k];
      S[k] = v; S.checked = false;
      if (S.mode === 'test' && T && !T.done) {
        if (P.AIM_KEYS.includes(k)) T.pass = P.passStep(T.pass, { type: 'aim', depth: S.depth });
        else if (k === 'depth') T.pass = P.passStep(T.pass, { type: 'depth', from, to: v });
      }
      if (WIRE_KEYS.includes(k)) S.arc = null;                        // the wire moved: the arc needs screening again
      if (k === 'rot') S.arc = P.arcVisit(S.arc || P.arcVisit(null, from), v);
      render();
      if (S.mode === 'learn') sayLater(k === 'rot' ? 'rot' : 'wire');
    });
    $('pn-check').addEventListener('click', check);
    $('pn-ideal').addEventListener('click', (e) => { if (S.mode !== 'learn') return; S.showIdeal = !S.showIdeal; e.currentTarget.setAttribute('aria-pressed', String(S.showIdeal)); render(); });
    const newCase = () => {
      S.seed = (S.seed % 999) + 1; S.cas = P.makeCase(S.seed, S.band); S.checked = false; S.showIdeal = false; S.arc = null; $('pn-ideal').setAttribute('aria-pressed', 'false');
      if (S.mode === 'test') startAttempt();
      render();
    };
    $('pn-new').addEventListener('click', newCase);
    $('pn-band').addEventListener('change', (e) => { S.band = P.BANDS[e.target.value] ? e.target.value : 'random'; newCase(); });
    $('pn-retry').addEventListener('click', () => { startAttempt(); render(); $('pn-shot-ap').focus(); });
    $('pn-mode-learn').addEventListener('click', () => setMode('learn'));
    $('pn-mode-test').addEventListener('click', () => setMode('test'));
    $('pn-shot-ap').addEventListener('click', () => shoot('ap'));
    $('pn-shot-lat').addEventListener('click', () => shoot('lat'));
    $('pn-shot-arc').addEventListener('click', () => shoot('arc'));
    $('pn-3d').addEventListener('click', (e) => { e.currentTarget.disabled = true; import('/lab/scfe-pinning/view3d.js').then((m) => m.mount($('pn-3d-host'), P, bones)).catch(() => { $('pn-3d-host').hidden = false; $('pn-3d-host').classList.add('pn-3d-msg'); $('pn-3d-host').textContent = 'The 3D view could not load on this device. The two flat views show everything you need.'; }); });
    $('pn-mode-help').textContent = HELP.learn;
    sources(); render();
    if (window.OSG_PINFILM) window.OSG_PINFILM.load().then((b) => { bones = b; render(); }).catch(() => {}); // the line drawing stays
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
