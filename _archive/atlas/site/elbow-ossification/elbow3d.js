// OrthoSG Atlas: 3D elbow for the ossification page. Loaded as written; three.js comes from the import map in index.html.
// Shapes: atlas/elbow-ossification/model, built by tools/atlas3d/elbow.build.mjs, which says what is real bone and what is illustration.
// The page script owns the age, the sex and which centres are on; it calls window.elbow3d(state) whenever they change.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight, Mesh, MeshStandardMaterial, Vector3,
  SRGBColorSpace, ACESFilmicToneMapping, FrontSide,
} from 'three';
import { unpack, supported } from '/atlas/anatomy/model.js';
import { OrbitControls } from '/atlas/anatomy/three/OrbitControls.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const root = $('#e3d'), BASE = '/atlas/elbow-ossification/model/';
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
// without 3D the page keeps the flat drawing, which follows the same slider
const flat = () => root.classList.remove('is-3d', 'is-loading');
if (supported()) init().catch(flat); else flat();

async function init() {
  const res = await fetch(BASE + 'elbow.json'); if (!res.ok) throw new Error('model');
  const { parts } = await res.json(), geos = await unpack(BASE + 'elbow.bin', parts);
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement, scene = new Scene(), camera = new PerspectiveCamera(24, 1, 10, 4000);
  scene.background = new Color('#081923'); scene.add(new HemisphereLight('#f4f1ea', '#5d6b72', 1.3));
  const key = new DirectionalLight('#fff6e6', 2.4), rim = new DirectionalLight('#9cc4e8', 0.8); scene.add(key, key.target, rim, rim.target);
  canvas.tabIndex = 0; canvas.setAttribute('role', 'application'); canvas.setAttribute('aria-label', "3D model of a right elbow. Arrow keys turn it, plus and minus zoom. The list beside it says which centres are visible at the chosen age.");
  canvas.addEventListener('wheel', (e) => { if (document.activeElement !== canvas) e.stopImmediatePropagation(); }, { capture: true, passive: true });
  const controls = new OrbitControls(camera, canvas); controls.enablePan = false; controls.enableDamping = false;
  canvas.style.touchAction = 'pan-y'; // up and down still scrolls the page

  const mids = {}, centres = [], cartilage = [];
  parts.forEach((p, i) => {
    const [kind, name] = p.n.split(':'), g = geos[i];
    const mat = kind === 'shaft' ? new MeshStandardMaterial({ color: '#e8dcc3', vertexColors: true, roughness: 0.72 })
      : kind === 'centre' ? new MeshStandardMaterial({ color: '#f2a22e', emissive: '#4a2800', roughness: 0.6 })
        : new MeshStandardMaterial({ color: '#a9cfd8', roughness: 0.35, transparent: true, opacity: 0.3, depthWrite: false, side: FrontSide });
    const m = new Mesh(g, mat);
    if (kind === 'centre') { // grows about its own middle
      const c = g.boundingBox.getCenter(new Vector3()); g.translate(-c.x, -c.y, -c.z); m.position.copy(c); m.userData.id = name.replace(/\d$/, ''); m.scale.setScalar(0.001); centres.push(m);
      (mids[m.userData.id] ??= []).push(c);
    } else if (kind === 'cartilage') { m.renderOrder = 2; cartilage.push(m); }
    scene.add(m);
  });
  const anchor = Object.fromEntries(Object.entries(mids).map(([k, v]) => [k, v.reduce((a, b) => a.clone().add(b)).multiplyScalar(1 / v.length)]));

  // ---------- labels: HTML, joined to their centre by a line, always on the nearer side ----------
  const NAME = { cap: 'Capitellum', rad: 'Radial head', med: 'Medial epicondyle', olec: 'Olecranon', tro: 'Trochlea', lat: 'Lateral epicondyle' };
  const lines = $('#e3d-lines'), tags = {};
  for (const id of Object.keys(NAME)) {
    const t = document.createElement('span'); t.className = 'e3d-tag'; t.textContent = NAME[id]; t.dataset.c = id; root.append(t);
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); lines.append(l); tags[id] = { t, l };
  }
  const right = new Vector3(), up = new Vector3(), back = new Vector3(), v = new Vector3();
  const side = (x, z) => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'Medial' : 'Lateral') : (z > 0 ? 'Front' : 'Back')); // a right elbow
  function label() {
    const w = root.clientWidth, h = root.clientHeight, cols = [[], []];
    for (const id of Object.keys(tags)) { v.copy(anchor[id]).project(camera); cols[v.x > 0.04 ? 1 : 0].push({ id, x: (v.x + 1) * w / 2, y: (1 - v.y) * h / 2 }); }
    cols.forEach((col, c) => {
      col.sort((a, b) => a.y - b.y); const gap = w < 520 ? 42 : 34, n = col.length; let y = 0;
      const start = Math.max(44, Math.min(h - 44 - gap * (n - 1), col.reduce((s, q) => s + q.y, 0) / n - gap * (n - 1) / 2));
      for (const q of col) {
        y = Math.max(start, y ? y + gap : 0, q.y - gap * 1.6); y = Math.min(y, h - 30);
        const { t, l } = tags[q.id], tw = t.offsetWidth, th = t.offsetHeight, x = c ? w - tw - 12 : 12;
        t.style.transform = `translate(${x}px,${y - th / 2}px)`;
        l.setAttribute('x1', c ? x - 5 : x + tw + 5); l.setAttribute('y1', y); l.setAttribute('x2', q.x); l.setAttribute('y2', q.y);
      }
    });
    $('#e3d-l').textContent = side(-right.x, -right.z); $('#e3d-r').textContent = side(right.x, right.z);
  }
  let raf = 0, anim = 0, grow = 0;
  const draw = () => {
    raf = 0; camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(right, up, back); const t = controls.target;
    key.target.position.copy(t); rim.target.position.copy(t);
    key.position.copy(t).addScaledVector(back, 300).addScaledVector(up, 240).addScaledVector(right, -200); rim.position.copy(t).addScaledVector(back, -200).addScaledVector(up, 100).addScaledVector(right, 300);
    renderer.render(scene, camera); label();
  };
  const request = () => { raf ||= requestAnimationFrame(draw); };
  controls.addEventListener('change', request);

  // ---------- views ----------
  const VIEW = { front: [0.0, 0.04, 1], side: [-1, 0.04, 0.02], back: [0.0, 0.12, -1] }, mid = new Vector3(-212, 1042, 66);
  let fit = 300;
  const polar = (q) => [q.length(), Math.atan2(q.x, q.z), Math.asin(Math.max(-0.999, Math.min(0.999, q.y / q.length())))];
  const place = (r, y, p) => { camera.position.set(r * Math.cos(p) * Math.sin(y), r * Math.sin(p), r * Math.cos(p) * Math.cos(y)).add(mid); controls.target.copy(mid); controls.update(); request(); };
  const now = () => polar(camera.position.clone().sub(mid));
  function view(name, fly) {
    cancelAnimationFrame(anim); const B = polar(new Vector3(...VIEW[name]).normalize().multiplyScalar(fit));
    if (!fly || REDUCE) { place(...B); return; }
    const A = now(), dy = Math.atan2(Math.sin(B[1] - A[1]), Math.cos(B[1] - A[1])), t0 = performance.now();
    const step = (n) => { const k = Math.min(1, Math.max(0, (n - t0) / 450)), e = k * k * (3 - 2 * k); place(A[0] + (B[0] - A[0]) * e, A[1] + dy * e, A[2] + (B[2] - A[2]) * e); if (k < 1) anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step);
  }
  const zoom = (k) => { const [r, y, p] = now(); place(Math.max(fit * 0.4, Math.min(fit * 2, r * k)), y, p); };
  canvas.addEventListener('pointerdown', () => cancelAnimationFrame(anim));
  canvas.addEventListener('keydown', (e) => {
    const s = 0.14, [r, y, p] = now(), act = { ArrowLeft: () => place(r, y - s, p), ArrowRight: () => place(r, y + s, p), ArrowUp: () => place(r, y, Math.min(1.4, p + s)), ArrowDown: () => place(r, y, Math.max(-1.4, p - s)), '+': () => zoom(0.88), '=': () => zoom(0.88), '-': () => zoom(1.14) }[e.key];
    if (act) { e.preventDefault(); cancelAnimationFrame(anim); act(); }
  });
  $$('[data-ev]').forEach((b) => b.addEventListener('click', () => view(b.dataset.ev, true)));
  $('#e3d-cart').addEventListener('change', (e) => { cartilage.forEach((m) => { m.visible = e.target.checked; }); request(); });

  // ---------- age: a centre appears at its age, then fills more of its cartilage. The growth is illustrative. ----------
  let first = true;
  window.elbow3d = ({ age, at, hide }) => {
    root.classList.toggle('nolabels', hide);
    for (const [id, { t, l }] of Object.entries(tags)) t.dataset.on = l.dataset.on = String(age >= at[id]);
    const goal = centres.map((m) => { const t = at[m.userData.id]; return age < t ? 0.001 : 0.5 + 0.5 * (age - t) / (16 - t); }), from = centres.map((m) => m.scale.x), t0 = performance.now();
    cancelAnimationFrame(grow);
    const step = (n) => { const k = first || REDUCE ? 1 : Math.min(1, Math.max(0, (n - t0) / 300)); centres.forEach((m, i) => { m.scale.setScalar(from[i] + (goal[i] - from[i]) * k); m.visible = m.scale.x > 0.01; }); request(); if (k < 1) grow = requestAnimationFrame(step); };
    step(t0); first = false;
  };

  root.prepend(canvas);
  let ratio = 0;
  const size = () => {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const f = Math.max(58, (w < 520 ? 78 : 62) / camera.aspect) / Math.tan((camera.fov * Math.PI) / 360); controls.minDistance = f * 0.4; controls.maxDistance = f * 2;
    if (!ratio) { fit = f; view('front'); } else if (Math.abs(f - fit) > 1) { const [r, y, p] = now(), k = r / fit; fit = f; place(k * f, y, p); }
    ratio = w / h; request();
  };
  root.classList.remove('is-loading'); size(); new ResizeObserver(size).observe(root);
  document.dispatchEvent(new Event('elbow3d')); // the page script answers with the current state
}
