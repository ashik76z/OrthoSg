'use strict';
// OrthoSG SCFE pinning simulator page. Draws two schematic fluoroscopy views and a rotating screening view.
// Inputs are integer sliders only. Nothing is stored or sent. DRAFT FOR CLINICIAN REVIEW.
(function () {
  const P = window.OSG_PIN; if (!P) return;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const fix = (n) => (Math.round(n * 10) / 10).toString();

  const S = { seed: 1, cas: P.makeCase(1), apY: -15, apDeg: 0, latZ: 20, latDeg: 0, depth: 40, rot: 0, showIdeal: false, checked: false };
  const SLIDERS = ['apY', 'apDeg', 'latZ', 'latDeg', 'depth', 'rot'];

  // view basis: 'ap' (x, y), 'lat' (x, z), or a beam rotation in degrees (x, y cos r - z sin r)
  function proj(p, view) {
    if (view === 'ap') return [p.x, -p.y];
    if (view === 'lat') return [p.x, -p.z];
    const r = (view * Math.PI) / 180; return [p.x, -(p.y * Math.cos(r) - p.z * Math.sin(r))];
  }
  const pt = (p, view) => proj(p, view).map(fix).join(',');

  function draw(svg, view, label) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const a = P.neckAxis(S.cas.slip);
    const L = (P.ENTRY_X + 14) / a.x;
    const base = { x: a.x * L, y: a.y * L, z: a.z * L };
    const [x0, y0] = proj({ x: 0, y: 0, z: 0 }, view), [x1, y1] = proj(base, view);
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len * P.NECK_R, ny = (x1 - x0) / len * P.NECK_R;
    if (view === 'ap') el('path', { d: `M${fix(x1 - 6)},${fix(y1 - 16)} L${fix(x1 + 18)},${fix(y1 - 16)} L${fix(x1 + 22)},60 L${fix(x1 - 2)},60 Z`, class: 'pn-bone' }, svg);
    el('polygon', { points: [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]].map((q) => q.map(fix).join(',')).join(' '), class: 'pn-bone' }, svg);
    el('circle', { cx: 0, cy: 0, r: P.R, class: 'pn-head' }, svg);
    el('polyline', { points: P.physisRim(S.cas.slip).concat([P.physisRim(S.cas.slip)[0]]).map((q) => pt(q, view)).join(' '), class: 'pn-physis' }, svg);
    if (S.showIdeal) {
      const i = P.idealSettings(S.cas.slip), w = P.wire(i);
      const t = { x: w.entry.x + w.dir.x * i.depth, y: w.entry.y + w.dir.y * i.depth, z: w.entry.z + w.dir.z * i.depth };
      el('line', { x1: proj(w.entry, view)[0], y1: proj(w.entry, view)[1], x2: proj(t, view)[0], y2: proj(t, view)[1], class: 'pn-ideal' }, svg);
    }
    const w = P.wire(S), back = { x: w.entry.x - w.dir.x * 16, y: w.entry.y - w.dir.y * 16, z: w.entry.z - w.dir.z * 16 };
    const tip = { x: w.entry.x + w.dir.x * S.depth, y: w.entry.y + w.dir.y * S.depth, z: w.entry.z + w.dir.z * S.depth };
    const [bx, by] = proj(back, view), [tx, ty] = proj(tip, view);
    el('line', { x1: fix(bx), y1: fix(by), x2: fix(tx), y2: fix(ty), class: 'pn-wire' }, svg);
    const inside = typeof view === 'number' ? P.looksInside(tip, view) : P.looksInside(tip, view === 'ap' ? 0 : 90);
    el('circle', { cx: fix(tx), cy: fix(ty), r: 1.8, class: inside ? 'pn-tip' : 'pn-tip out' }, svg);
    const t = el('text', { x: -46, y: -50, class: 'pn-label' }, svg); t.textContent = label;
    const m = el('text', { x: 64, y: -50, class: 'pn-label', 'text-anchor': 'end' }, svg); m.textContent = view === 'lat' ? 'anterior ↑' : 'lateral →';
  }

  function render() {
    for (const k of SLIDERS) { $('pn-' + k + '-v').textContent = S[k]; }
    $('pn-case').textContent = `Slip angle ${S.cas.slip}° (${S.cas.grade}, schematic case ${S.seed})`;
    draw($('pn-ap'), 'ap', 'AP');
    draw($('pn-lat'), 'lat', 'Frog lateral');
    draw($('pn-arc'), S.rot, `Beam ${S.rot}°`);
    const sc = P.score(P.wire(S), S.depth, S.cas.slip);
    const tipLooks = P.looksInside(sc.tip, S.rot);
    $('pn-arc-read').textContent = sc.penetrated ? (tipLooks ? 'At this angle the tip looks inside the head.' : 'At this angle the tip is seen outside the head.') : 'Tip is inside the bone.';
    if (S.checked) report(sc); else $('pn-out').textContent = '';
    const detail = { S: { ...S }, sc }; window.__osgPinLast = detail;
    document.dispatchEvent(new CustomEvent('osg-pin-change', { detail }));
  }

  function line(list, ok, text) { const li = document.createElement('li'); li.className = ok ? 'ok' : 'no'; li.textContent = (ok ? '✓ ' : '✗ ') + text; list.appendChild(li); }
  function report(sc) {
    const out = $('pn-out'); out.textContent = '';
    const ul = document.createElement('ul'); out.appendChild(ul);
    line(ul, sc.apCentre, `AP: wire passes ${sc.apOff} mm from the head centre (centre zone ${fix(P.TOL.centre)} mm).`);
    line(ul, sc.latCentre, `Lateral: wire passes ${sc.latOff} mm from the head centre (centre zone ${fix(P.TOL.centre)} mm).`);
    if (sc.penetrated) line(ul, false, `Tip is ${fix(-sc.gap)} mm through the articular surface.` + (sc.hiddenOnStandardViews ? ` It looks inside the head on both AP and lateral; it is seen outside only with the beam at ${sc.revealedAt[0]}° to ${sc.revealedAt[sc.revealedAt.length - 1]}°.` : ''));
    else if (!sc.crossesPhysis) line(ul, false, sc.neckBreach ? 'Tip has left the femoral neck.' : 'Tip has not crossed the physis yet.');
    else line(ul, sc.tipOk, `Tip is ${sc.gap} mm short of the articular surface (pass ${P.TOL.tipMin} to ${P.TOL.tipMax} mm; the technique paper describes about 3 mm, this page asks for at least 5).`);
    const p = document.createElement('p'); p.className = 'pn-angle';
    p.textContent = `Angle between the wire and the perpendicular to the physis: ${sc.angleToPhysisNormal}°. Shown for discussion, not scored.`;
    out.appendChild(p);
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
    for (const k of SLIDERS) $('pn-' + k).addEventListener('input', (e) => { S[k] = parseInt(e.target.value, 10); S.checked = false; render(); });
    $('pn-check').addEventListener('click', () => { S.checked = true; render(); });
    $('pn-ideal').addEventListener('click', (e) => { S.showIdeal = !S.showIdeal; e.currentTarget.setAttribute('aria-pressed', String(S.showIdeal)); render(); });
    $('pn-new').addEventListener('click', () => { S.seed = (S.seed % 999) + 1; S.cas = P.makeCase(S.seed); S.checked = false; S.showIdeal = false; $('pn-ideal').setAttribute('aria-pressed', 'false'); render(); });
    $('pn-3d').addEventListener('click', (e) => { e.currentTarget.disabled = true; import('/lab/scfe-pinning/view3d.js').then((m) => m.mount($('pn-3d-host'), P)).catch(() => { $('pn-3d-host').textContent = 'The 3D view could not load on this device. The two flat views show everything you need.'; }); });
    sources(); render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
