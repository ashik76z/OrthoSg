// OrthoSG Atlas: 3D anatomy viewer, loaded as written (no bundling). three.js comes from ./three through the import map in index.html.
// Shapes and names come from /atlas/anatomy/models (BodyParts3D, CC BY 4.0), built by anatomy.build.mjs. Nothing is drawn here.
// Data axes: +x patient's left, -y front, +z up, millimetres. Scene axes: +X patient's left, +Y up, +Z front.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight, Group, Mesh, MeshStandardMaterial,
  BufferGeometry, BufferAttribute, Raycaster, Vector2, Vector3, Box3, SRGBColorSpace, ACESFilmicToneMapping, PCFSoftShadowMap,
} from 'three';
import { OrbitControls } from './three/OrbitControls.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const root = $('#a3d'), statusEl = $('#a3d-status'), nameEl = $('#a3d-name'), kindEl = $('#a3d-kind'), find = $('#a3d-find');
const BASE = '/atlas/anatomy/models/';
const LAYERS = ['bone', 'soft', 'muscle', 'artery'];
const KIND = { bone: 'Bone', soft: 'Cartilage, disc or ligament', muscle: 'Muscle', artery: 'Artery' };
const COLOUR = { bone: '#e8dcc3', soft: '#9cc7cf', muscle: '#a9544a', artery: '#e23a2c' };
const PICK = new Color('#f2a93b');
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const say = (t) => { statusEl.textContent = t; };

function supported() {
  if (typeof DecompressionStream === 'undefined') return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
function failed() { root.classList.remove('is-loading'); say('The model did not load. Check the connection and reload the page.'); }
if (root && supported()) init().catch(failed);
else if (root) say('This browser cannot show the 3D model. The picture is a still view of it.');

// ---------- models ----------
const unzig = (z) => (z >>> 1) ^ -(z & 1);
async function unpack(url, parts) {
  const res = await fetch(url); if (!res.ok) throw new Error(url);
  const buf = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return parts.map((p) => {
    const nv = p.v * 3, pos = new Float32Array(nv), idx = new Uint32Array(p.i);
    const axis = [0, 1, 2].map((a) => {
      const out = new Float32Array(p.v); let q = 0;
      for (let k = 0; k < p.v; k++) { const j = p.o + a * p.v + k; q += unzig(buf[j] | (buf[j + nv] << 8)); out[k] = p.lo[a] + q * p.s; }
      return out;
    });
    for (let k = 0; k < p.v; k++) { pos[k * 3] = axis[0][k]; pos[k * 3 + 1] = axis[2][k]; pos[k * 3 + 2] = -axis[1][k]; }
    const io = p.o + nv * 2; let top = 0;
    for (let k = 0; k < p.i; k++) { const i = top - (buf[io + k] | (buf[io + p.i + k] << 8)); if (i === top) top++; idx[k] = i; }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(new BufferAttribute(idx, 1)); g.computeVertexNormals();
    hollow(g); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  });
}
// Darkens hollows and lightens ridges a little, measured from the mesh itself, so foramina and grooves read clearly.
function hollow(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, n = P.length / 3;
  const s = new Float32Array(n), c = new Uint16Array(n), col = new Float32Array(n * 3);
  const edge = (a, b) => {
    a *= 3; b *= 3; const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2];
    s[a / 3] += (x * N[a] + y * N[a + 1] + z * N[a + 2]) / (Math.hypot(x, y, z) || 1); c[a / 3]++;
  };
  for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) { const a = I[k + e], b = I[k + (e + 1) % 3]; edge(a, b); edge(b, a); }
  for (let i = 0; i < n; i++) {
    const t = Math.max(0.5, Math.min(1.08, 0.97 - 0.95 * (c[i] ? s[i] / c[i] : 0))), warm = t < 0.95;
    col[i * 3] = t; col[i * 3 + 1] = warm ? t * 0.97 : t; col[i * 3 + 2] = warm ? t * 0.93 : t;
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
}

async function init() {
  const res = await fetch(BASE + 'manifest.json'); if (!res.ok) throw new Error('manifest');
  const manifest = await res.json();
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0; canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', '3D anatomy model. Arrow keys turn it, plus and minus zoom. Use the Find a structure list to pick a part by name.');

  const scene = new Scene(); scene.background = new Color('#081923');
  scene.add(new HemisphereLight('#f4f1ea', '#22343f', 1.25));
  const camera = new PerspectiveCamera(28, 1, 1, 12000);
  const key = new DirectionalLight('#fff6e6', 2.5);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.radius = 4;
  const rim = new DirectionalLight('#9cc4e8', 0.9);
  scene.add(key, key.target, rim, rim.target);
  // a wheel over the picture scrolls the page until the picture has been clicked. Registered before OrbitControls on purpose.
  canvas.addEventListener('wheel', (e) => { if (document.activeElement !== canvas) e.stopImmediatePropagation(); }, { capture: true, passive: true });
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; controls.enableDamping = false; controls.rotateSpeed = 0.9;
  canvas.style.touchAction = 'pan-y'; // one finger up and down still scrolls the page; sideways turns, two fingers zoom
  root.prepend(canvas); root.classList.add('is-live');

  // ---------- state ----------
  let region = '', group = null, meshes = [], loaded = {}, radius = 300, fit = 1000, anim = 0, raf = 0, turn = 0;
  let picked = null, hover = null, alone = false, quiz = null;
  const on = new Set(['bone', 'soft']), box = new Box3(), centre = new Vector3();
  const back = new Vector3(), right = new Vector3(), up = new Vector3();

  // the main light stays over the viewer's shoulder, so every view is lit the same way
  function light() {
    camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(right, up, back);
    const d = radius * 3, t = controls.target, s = key.shadow.camera;
    key.target.position.copy(t); rim.target.position.copy(t);
    key.position.copy(t).addScaledVector(back, d).addScaledVector(up, d * 0.75).addScaledVector(right, -d * 0.6);
    rim.position.copy(t).addScaledVector(back, -d * 0.6).addScaledVector(up, d * 0.4).addScaledVector(right, d);
    s.left = s.bottom = -radius * 1.5; s.right = s.top = radius * 1.5; s.near = 1; s.far = radius * 9; s.updateProjectionMatrix();
  }
  // which side of the body faces each edge of the picture
  const edgeName = (x, z) => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'Left' : 'Right') : (z > 0 ? 'Front' : 'Back'));
  const request = () => {
    raf ||= requestAnimationFrame(() => {
      raf = 0; light(); renderer.render(scene, camera);
      $('#a3d-l').textContent = edgeName(-right.x, -right.z); $('#a3d-r').textContent = edgeName(right.x, right.z);
    });
  };
  controls.addEventListener('change', request);

  const shown = (m) => on.has(m.userData.layer) && !m.userData.hidden;
  function paint() {
    const target = quiz ? quiz.target : picked;
    for (const m of meshes) {
      const mat = m.material, lit = m === target;
      const faint = !lit && (quiz ? m.userData.layer !== 'bone' || target.userData.layer !== 'bone' : alone && !!picked);
      m.visible = lit || shown(m);
      mat.color.set(COLOUR[m.userData.layer]); mat.emissive.set('#000000');
      if (lit) { mat.color.copy(PICK); mat.emissive.set('#5a3000'); } else if (m === hover && !quiz) mat.emissive.set('#2a2418');
      if (mat.transparent !== faint) { mat.transparent = faint; mat.needsUpdate = true; }
      mat.opacity = !faint ? 1 : quiz && m.userData.layer === 'bone' ? 0.35 : 0.12; mat.depthWrite = !faint; m.castShadow = !faint;
    }
    $('#a3d-alone').setAttribute('aria-pressed', String(alone));
    $('#a3d-alone').disabled = $('#a3d-hide').disabled = !picked;
    $('#a3d-all').disabled = !meshes.some((m) => m.userData.hidden);
    request();
  }

  // from the whole skeleton, a picked bone offers its own region
  const LINKS = [[/vertebra|atlas|axis|sacrum/i, 'spine'], [/clavicle|scapula|manubrium/i, 'shoulder'], [/humerus|radius|ulna/i, 'elbow'], [/hip bone|femur/i, 'hip'],
    [/toe|metatarsal|talus|calcaneus|cuboid|cuneiform|navicular/i, 'foot'], [/patella|tibia|fibula/i, 'knee'],
    [/finger|thumb|metacarpal|scaphoid|lunate|triquetrum|pisiform|trapezium|trapezoid|capitate|hamate/i, 'hand']];
  function pick(m, announce = true) {
    picked = m; if (!m) alone = false;
    nameEl.textContent = m ? m.userData.name : 'Tap any part to name it';
    kindEl.textContent = m ? KIND[m.userData.layer] : '';
    find.value = m ? m.userData.key : '';
    const go = $('#a3d-go'), r = m && region === 'whole' ? (LINKS.find(([re]) => re.test(m.userData.name)) ?? [])[1] : null;
    go.hidden = !r; if (r) { go.textContent = `Open ${$(`.a3d-regions [data-r="${r}"]`).textContent.trim().toLowerCase()} in detail`; go.dataset.go = r; }
    if (announce && m) say(`${m.userData.name}. ${KIND[m.userData.layer]}.`);
    paint();
  }
  function options() {
    find.textContent = ''; find.append(new Option('Find a structure', ''));
    const TITLE = { bone: 'Bones', soft: 'Cartilage, discs and ligaments', muscle: 'Muscles', artery: 'Arteries' };
    for (const l of LAYERS) {
      const ms = meshes.filter((m) => m.userData.layer === l && on.has(l)); if (!ms.length) continue;
      const g = document.createElement('optgroup'); g.label = TITLE[l];
      ms.forEach((m) => g.append(new Option(m.userData.name, m.userData.key))); find.append(g);
    }
    find.value = picked ? picked.userData.key : '';
  }

  function layer(name) {
    const def = manifest.regions[region].layers[name]; if (!def) return null;
    const r = region, g = group, mine = loaded;
    return mine[name] ??= unpack(`${BASE}${r}-${name}.bin`, def.parts).then((geos) => {
      if (g !== group) { geos.forEach((x) => x.dispose()); return; }
      geos.forEach((geo, i) => {
        const m = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: { bone: 0.72, artery: 0.45 }[name] ?? 0.62, metalness: 0 }));
        m.receiveShadow = true; m.userData = { layer: name, name: def.parts[i].n, key: `${name}:${i}` };
        meshes.push(m); g.add(m);
      });
    }).catch((e) => { delete mine[name]; throw e; });
  }

  // ---------- camera ----------
  const VIEW = { front: [0, 0.06, 1], back: [0, 0.06, -1], right: [-1, 0.06, 0], left: [1, 0.06, 0], top: [0, 1, 0.02], under: [0, -1, 0.02] };
  const START = { whole: [-0.35, 0.05, 1], spine: [-0.8, 0.1, -0.75], shoulder: [-0.55, 0.2, 1], elbow: [-0.1, 0.05, 1], hand: [0.05, 0.05, 1], hip: [-0.45, 0.12, 1], knee: [-0.45, 0.12, 1], foot: [-1, 0.45, 0.65] };
  function frame(dir, fly) {
    const d = new Vector3(...dir).normalize(), size = box.getSize(new Vector3()), half = Math.tan((camera.fov * Math.PI) / 360);
    const flat = Math.hypot(d.x, d.z) || 0.001, ay = Math.abs(d.y);
    const wide = (Math.abs(d.z) * size.x + Math.abs(d.x) * size.z) / flat, tall = size.y * (1 - ay) + ay * Math.max(size.z, size.x);
    const deep = Math.abs(d.x) * size.x + Math.abs(d.z) * size.z + ay * size.y;
    fit = Math.max(tall, wide / camera.aspect) / 2 / half * 1.1 + deep / 2;
    controls.minDistance = fit * 0.2; controls.maxDistance = fit * 4; radius = size.length() / 2;
    move(centre.clone().addScaledVector(d, fit), fly);
  }
  const polar = (q) => [q.length(), Math.atan2(q.x, q.z), Math.asin(Math.max(-0.999, Math.min(0.999, q.y / q.length())))];
  const place = (r, y, p) => { camera.position.set(r * Math.cos(p) * Math.sin(y), r * Math.sin(p), r * Math.cos(p) * Math.cos(y)).add(controls.target); controls.update(); request(); };
  function move(to, fly) {
    cancelAnimationFrame(anim);
    if (!fly || REDUCE) { controls.target.copy(centre); camera.position.copy(to); controls.update(); request(); return; }
    // turn around the model, never through it
    const t0 = performance.now(), from = controls.target.clone(), A = polar(camera.position.clone().sub(from)), B = polar(to.clone().sub(centre));
    const dy = Math.atan2(Math.sin(B[1] - A[1]), Math.cos(B[1] - A[1]));
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / 420)), e = k * k * (3 - 2 * k);
      controls.target.lerpVectors(from, centre, e); place(A[0] + (B[0] - A[0]) * e, A[1] + dy * e, A[2] + (B[2] - A[2]) * e);
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  const zoom = (k) => { const [r, y, p] = polar(camera.position.clone().sub(controls.target)); place(Math.max(fit * 0.2, Math.min(fit * 4, r * k)), y, p); };

  async function open(r, first) {
    if (r === region) return;
    const mine = ++turn; endQuiz(); picked = hover = null; alone = false;
    if (group) { scene.remove(group); meshes.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); }
    region = r; group = new Group(); scene.add(group); meshes = []; loaded = {};
    const def = manifest.regions[r], [x0, y0, z0, x1, y1, z1] = def.box;
    box.set(new Vector3(x0, z0, -y1), new Vector3(x1, z1, -y0)); box.getCenter(centre);
    $$('.a3d-regions [data-r]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === r)));
    $$('[data-layer]').forEach((b) => { const has = !!def.layers[b.dataset.layer]; b.disabled = !has; b.setAttribute('aria-pressed', String(has && on.has(b.dataset.layer))); });
    const tab = $(`.a3d-regions [data-r="${r}"]`), row = tab.parentElement; row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
    if (!first) { const u = new URL(location.href); u.searchParams.set('r', r); history.replaceState(null, '', u); }
    delete root.dataset.ready; root.classList.add('is-loading'); say('Loading the model');
    frame(START[r]);
    await Promise.all(LAYERS.filter((l) => on.has(l)).map(layer));
    if (mine !== turn) return;
    root.classList.remove('is-loading'); options(); pick(null, false);
    say(`${$(`.a3d-regions [data-r="${r}"]`).textContent.trim()} loaded, ${meshes.length} parts.`);
    root.dataset.ready = r;
  }

  // ---------- controls ----------
  $$('.a3d-regions [data-r]').forEach((b) => b.addEventListener('click', () => open(b.dataset.r).catch(failed)));
  $('#a3d-go').addEventListener('click', (e) => open(e.currentTarget.dataset.go).catch(failed));
  $$('[data-layer]').forEach((b) => b.addEventListener('click', async () => {
    const l = b.dataset.layer, now = !on.has(l), mine = turn;
    if (now) on.add(l); else on.delete(l);
    b.setAttribute('aria-pressed', String(now)); endQuiz();
    if (now) {
      root.classList.add('is-loading');
      try { await layer(l); } catch { on.delete(l); b.setAttribute('aria-pressed', 'false'); failed(); return; }
      if (mine !== turn) return;
      root.classList.remove('is-loading');
    }
    if (picked && !on.has(picked.userData.layer)) pick(null, false);
    options(); paint(); say(`${b.textContent.trim()} ${now ? 'shown' : 'hidden'}.`);
  }));
  $$('[data-view]').forEach((b) => b.addEventListener('click', () => { frame(VIEW[b.dataset.view], true); say(`View: ${b.textContent.trim()}.`); }));
  $('#a3d-in').addEventListener('click', () => zoom(0.8)); $('#a3d-out').addEventListener('click', () => zoom(1.25));
  const unhide = () => meshes.forEach((m) => { m.userData.hidden = false; });
  $('#a3d-reset').addEventListener('click', () => { unhide(); endQuiz(); pick(null, false); frame(START[region], true); say('View reset.'); });
  $('#a3d-alone').addEventListener('click', () => { alone = !alone; paint(); });
  $('#a3d-hide').addEventListener('click', () => { const n = picked.userData.name; picked.userData.hidden = true; pick(null, false); say(`${n} hidden.`); });
  $('#a3d-all').addEventListener('click', () => { unhide(); paint(); say('All parts shown.'); });
  find.addEventListener('change', () => { const m = meshes.find((x) => x.userData.key === find.value) ?? null; if (m) m.userData.hidden = false; pick(m); });
  canvas.addEventListener('keydown', (e) => {
    const s = 0.14, [r, y, p] = polar(camera.position.clone().sub(controls.target)), tilt = (d) => place(r, y, Math.max(-1.5, Math.min(1.5, p + d)));
    const act = { ArrowLeft: () => place(r, y - s, p), ArrowRight: () => place(r, y + s, p), ArrowUp: () => tilt(s), ArrowDown: () => tilt(-s), '+': () => zoom(0.88), '=': () => zoom(0.88), '-': () => zoom(1.14) }[e.key];
    if (act) { e.preventDefault(); act(); }
  });

  // ---------- pointing ----------
  const ray = new Raycaster(), at = new Vector2();
  const hit = (e) => {
    const b = canvas.getBoundingClientRect(); at.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
    ray.setFromCamera(at, camera); return ray.intersectObjects(meshes.filter((m) => m.visible && !m.material.transparent), false)[0]?.object ?? null;
  };
  let down = null, wait = 0;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => { if (down && !quiz && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) pick(hit(e)); down = null; });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || quiz || wait) return;
    wait = requestAnimationFrame(() => { wait = 0; const m = hit(e); canvas.style.cursor = m ? 'pointer' : 'grab'; if (m !== hover) { hover = m; paint(); } });
  });
  canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; paint(); } });

  // ---------- name that structure: five parts, answered before the name is shown ----------
  const qBox = $('#a3d-quiz'), qA = $('#a3d-qa'), qW = $('#a3d-qw'), qH = $('#a3d-qh'), next = $('#a3d-next');
  const mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function endQuiz() { if (!quiz) return; quiz = null; qBox.hidden = true; $('#a3d-browse').hidden = false; paint(); }
  function ask() {
    const m = quiz.list[quiz.n], own = m.userData.name; quiz.target = m; quiz.done = false;
    const others = mix(new Set(meshes.filter((x) => x.userData.layer === m.userData.layer && x.userData.name !== own).map((x) => x.userData.name))).slice(0, 3);
    qH.textContent = `Name the highlighted part (${quiz.n + 1} of ${quiz.list.length})`; qA.textContent = qW.textContent = ''; next.hidden = true;
    for (const n of mix([own, ...others])) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.addEventListener('click', () => answer(b)); qA.append(b); }
    // turn to the side of the model the part sits on
    const c = m.geometry.boundingBox.getCenter(new Vector3()).sub(centre).setY(0), d = c.length() > radius * 0.06 ? c.normalize() : new Vector3(0, 0, 1);
    paint(); frame([d.x, 0.15, d.z], true); qH.focus({ preventScroll: true });
    if (innerWidth <= 900) root.scrollIntoView(); // stacked layout: keep the model and the answers on one screen
  }
  function answer(b) {
    if (quiz.done) return; quiz.done = true;
    const own = quiz.target.userData.name, right = b.textContent === own, last = quiz.n + 1 === quiz.list.length; if (right) quiz.score++;
    [...qA.children].forEach((x) => { x.dataset.state = x.textContent === own ? 'right' : x === b ? 'wrong' : ''; });
    qW.textContent = `${right ? 'Correct.' : 'Not quite.'} This is: ${own}.${last ? ` You named ${quiz.score} of ${quiz.list.length}.` : ''}`;
    next.hidden = false; next.textContent = last ? 'Try five more' : 'Next part'; next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' });
  }
  function start() {
    const vis = meshes.filter(shown), pool = vis.filter((m) => vis.filter((x) => x.userData.layer === m.userData.layer).length > 3);
    if (pool.length < 5) { say('Turn on bones or muscles first, then start the test.'); return; }
    pick(null, false); quiz = { list: mix(pool).slice(0, 5), n: 0, score: 0 }; qBox.hidden = false; $('#a3d-browse').hidden = true; ask();
  }
  $('#a3d-test').addEventListener('click', start);
  $('#a3d-start2').addEventListener('click', () => { root.scrollIntoView({ block: 'center' }); start(); });
  next.addEventListener('click', () => { if (quiz.n + 1 === quiz.list.length) { endQuiz(); start(); } else { quiz.n++; ask(); } });
  $('#a3d-stop').addEventListener('click', () => { endQuiz(); $('#a3d-test').focus({ preventScroll: true }); });

  let ratio = 0;
  const size = () => {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (region && Math.abs(ratio - w / h) > 0.15) { const o = camera.position.clone().sub(controls.target); frame([o.x, o.y, o.z]); }
    ratio = w / h; request();
  };
  size(); new ResizeObserver(size).observe(root);

  const want = new URLSearchParams(location.search).get('r');
  await open(Object.hasOwn(manifest.regions, want ?? '') ? want : 'whole', true);
}
