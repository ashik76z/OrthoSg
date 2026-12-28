// /lab/draw-the-line: the same figure as a 3D model that can be turned. Loaded only when the learner asks for it.
// It opens on exactly the measuring view. Lines are never drawn or scored here: turning a bone changes the angles on the film.
// Shapes: lab/draw-the-line/bones/bones.bin, built by tools/atlas3d/lab.build.mjs with the pictures and landmarks.
import {
  WebGLRenderer, Scene, OrthographicCamera, Color, HemisphereLight, DirectionalLight, Group, Mesh, MeshStandardMaterial, Matrix4, Vector3,
  SRGBColorSpace, ACESFilmicToneMapping, DoubleSide,
} from 'three';
import { unpack, supported } from '/lab/draw-the-line/model.js';
import { OrbitControls } from '/lab/draw-the-line/three/OrbitControls.js';

const BASE = '/lab/draw-the-line/bones/';
const COLOUR = { pelvis: '#c4beb0', ulna: '#d6ceb8', epi: '#f0d6aa', distal: '#f0d6aa' };
let geos = null, view = null;

async function load() {
  if (geos) return geos;
  const res = await fetch(`${BASE}bones.json`); if (!res.ok) throw new Error('model');
  const { parts } = await res.json(), list = await unpack(`${BASE}bones.bin`, parts);
  geos = new Map(parts.map((p, i) => [p.n, { p, g: list[i] }]));
  return geos;
}

function makeView(host) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement, scene = new Scene(), camera = new OrthographicCamera(-200, 200, 200, -200, 1, 4000), figure = new Group();
  scene.background = new Color('#081923'); scene.add(new HemisphereLight('#f4f1ea', '#5d6b72', 1.3), figure);
  const key = new DirectionalLight('#fff6e6', 2.3); scene.add(key, key.target);
  canvas.tabIndex = 0; canvas.setAttribute('role', 'application'); canvas.setAttribute('aria-label', '3D model of this figure. Arrow keys turn it, plus and minus zoom.');
  canvas.addEventListener('wheel', (e) => { if (document.activeElement !== canvas) e.stopImmediatePropagation(); }, { capture: true, passive: true });
  const controls = new OrbitControls(camera, canvas); controls.enablePan = false; controls.enableDamping = false; controls.minZoom = 0.6; controls.maxZoom = 5;
  canvas.style.touchAction = 'pan-y';
  let raf = 0; const right = new Vector3(), up = new Vector3(), back = new Vector3();
  const draw = () => { raf = 0; camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(right, up, back); key.position.copy(back).multiplyScalar(300).addScaledVector(up, 240).addScaledVector(right, -200); renderer.render(scene, camera); };
  const request = () => { raf ||= requestAnimationFrame(draw); };
  controls.addEventListener('change', request);
  const turn = (dx, dy) => { const p = camera.position, r = p.length(), y = Math.atan2(p.x, p.z) + dx, a = Math.max(-1.4, Math.min(1.4, Math.asin(p.y / r) + dy)); p.set(r * Math.cos(a) * Math.sin(y), r * Math.sin(a), r * Math.cos(a) * Math.cos(y)); controls.update(); request(); };
  const zoom = (k) => { camera.zoom = Math.max(0.6, Math.min(5, camera.zoom * k)); camera.updateProjectionMatrix(); request(); };
  canvas.addEventListener('keydown', (e) => {
    const act = { ArrowLeft: () => turn(-0.14, 0), ArrowRight: () => turn(0.14, 0), ArrowUp: () => turn(0, 0.14), ArrowDown: () => turn(0, -0.14), '+': () => zoom(1.14), '=': () => zoom(1.14), '-': () => zoom(0.88) }[e.key];
    if (act) { e.preventDefault(); act(); }
  });
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (w && h) { renderer.setSize(w, h, false); request(); } };
  host.append(canvas); new ResizeObserver(size).observe(host);
  const home = () => { camera.zoom = 1; camera.position.set(0, 0, 1500); controls.target.set(0, 0, 0); camera.updateProjectionMatrix(); controls.update(); request(); };
  return { canvas, figure, size, home };
}

/** show figure `id` in `host`. pieces: [{ id, m }] with m the 2D matrix (a b c d e f) that places the piece on the 400-unit stage */
export async function show(host, id, pieces) {
  if (!supported()) throw new Error('webgl');
  const all = await load(); view ??= makeView(host);
  for (const o of view.figure.children) o.material.dispose();
  view.figure.clear();
  for (const { id: part, m: [a, b, c, d, e, f] } of pieces) {
    const hit = all.get(`${id}:${part}`); if (!hit) continue;
    const { p, g } = hit, cart = p.kind === 'cartilage';
    const mat = new MeshStandardMaterial(cart ? { color: '#a9cfd8', transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.4 }
      : p.kind === 'centre' ? { color: '#f2a22e', emissive: '#4a2800', roughness: 0.6 } : { color: COLOUR[part] || '#e8dcc3', vertexColors: true, roughness: 0.72, side: DoubleSide });
    // stage (u right, v down, d to the viewer) to scene (X right, Y up, Z to the viewer). unpack() has stored u, v, d as X = u, Y = d, Z = -v.
    const mesh = new Mesh(g, mat), s = Math.hypot(a, b);
    mesh.matrixAutoUpdate = false; mesh.renderOrder = cart ? 2 : 0;
    mesh.matrix.set(a, 0, -c, e - 200, -b, 0, d, 200 - f, 0, s, 0, 0, 0, 0, 0, 1);
    view.figure.add(mesh);
  }
  view.size(); view.home(); view.canvas.focus({ preventScroll: true });
}
export const reset = () => view?.home();
