// OrthoSG Atlas — SCFE 3D view. Source for /atlas/scfe/scfe3d.js (bundled with esbuild; see README.md).
// Schematic geometry only: primitive shapes, not an anatomical model. Units: femoral head radius = 1.
// Axes: +X lateral, +Y superior, +Z anterior. Head centre at the origin and fixed.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight,
  Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, SphereGeometry, CircleGeometry,
  LatheGeometry, CylinderGeometry, TorusGeometry, Vector2, Vector3, Quaternion, DoubleSide, SRGBColorSpace, ACESFilmicToneMapping
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const root = document.getElementById('v3d');
const slider = document.getElementById('slip');
const modeBtns = [...document.querySelectorAll('[data-view]')];
const camBtns = [...document.querySelectorAll('[data-cam]')];

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
}

if (root && slider && webglOK()) init();

function init() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Rotatable 3D schematic of the hip. The femoral head stays in the translucent acetabulum while the femoral neck displaces superiorly and anteriorly as the slip increases.');
  root.prepend(renderer.domElement);

  const scene = new Scene();
  const bg = new Color('#0b1628');
  scene.background = bg;
  scene.fog = new Fog(bg, 11, 16.5);
  scene.add(new HemisphereLight('#f2f5f8', '#2a3c55', 1.5));
  const key = new DirectionalLight('#ffffff', 2.2); key.position.set(-3, 5, 6); scene.add(key);
  const rim = new DirectionalLight('#7aa7ff', 1.0); rim.position.set(4, -2, -5); scene.add(rim);

  const bone = new MeshStandardMaterial({ color: '#d7dee5', roughness: 0.62, metalness: 0 });
  const boneDark = new MeshStandardMaterial({ color: '#b9c6d3', roughness: 0.7, metalness: 0 });
  const Y = new Vector3(0, 1, 0);
  const orient = (obj, dir) => obj.quaternion.copy(new Quaternion().setFromUnitVectors(Y, dir.clone().normalize()));

  // Neck axis: 45 degrees below horizontal (neck-shaft angle ~135), slight anteversion
  const ante = 10 * Math.PI / 180;
  const a = new Vector3(Math.cos(Math.PI / 4) * Math.cos(ante), -Math.sin(Math.PI / 4), -Math.cos(Math.PI / 4) * Math.sin(ante)).normalize();
  const sup = new Vector3(Math.sin(Math.PI / 4), Math.cos(Math.PI / 4), 0).normalize(); // superior, perpendicular to the neck in the coronal plane

  // Epiphysis (fixed): hemisphere on the head side of the physis, plus the physeal plate
  const epi = new Mesh(new SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), bone);
  orient(epi, a.clone().negate()); scene.add(epi);
  const physis = new Mesh(new CircleGeometry(1.0, 64), new MeshStandardMaterial({ color: '#2b4a5e', side: DoubleSide, roughness: 0.9 }));
  physis.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), a)); scene.add(physis);

  // Acetabulum (fixed, translucent): hemispherical cup opening laterally, inferiorly and anteriorly
  const dome = new Vector3(-0.62, 0.7, -0.3).normalize();
  const cup = new Mesh(new SphereGeometry(1.14, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2),
    new MeshStandardMaterial({ color: '#b8c9da', transparent: true, opacity: 0.32, side: DoubleSide, depthWrite: false, roughness: 0.4 }));
  orient(cup, dome); scene.add(cup);
  const rimRing = new Mesh(new TorusGeometry(1.14, 0.025, 8, 96), new MeshBasicMaterial({ color: '#9fb3c6', transparent: true, opacity: 0.7 }));
  rimRing.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dome)); scene.add(rimRing);

  // Femur below the physis (moves as one group)
  const femur = new Group(); scene.add(femur);
  const prof = [[0, 0], [1.0, 0], [0.95, 0.12], [0.88, 0.35], [0.84, 0.65], [0.83, 1.95], [0, 1.95]].map(([x, y]) => new Vector2(x, y));
  const neck = new Mesh(new LatheGeometry(prof, 64), bone); orient(neck, a); femur.add(neck);
  const base = a.clone().multiplyScalar(1.8);
  const shaft = new Mesh(new CylinderGeometry(0.66, 0.62, 9, 48), bone);
  shaft.position.set(base.x + 0.32, base.y - 4.2, base.z); femur.add(shaft);
  const gt = new Mesh(new SphereGeometry(1, 40, 24), bone);
  gt.scale.set(0.72, 0.95, 0.7); gt.position.set(base.x + 0.5, base.y + 0.35, base.z - 0.1); femur.add(gt);
  // Ghost of the neck before the slip (fixed), shown faintly once the neck has moved
  const ghost = new Mesh(new LatheGeometry(prof, 16), new MeshBasicMaterial({ color: '#e9eef2', wireframe: true, transparent: true, opacity: 0 }));
  orient(ghost, a); scene.add(ghost);
  const lt = new Mesh(new SphereGeometry(0.3, 24, 16), boneDark);
  lt.position.set(base.x - 0.35, base.y - 0.95, base.z - 0.3); femur.add(lt);

  // Klein's line: along the superior border of the neck in the coronal plane, dashed, moves with the neck
  const aXY = new Vector3(a.x, a.y, 0).normalize();
  const dashMat = new MeshBasicMaterial({ color: '#2fb3a7' });
  for (let t = -1.7; t < 3.4; t += 0.24) {
    const p0 = aXY.clone().multiplyScalar(t).add(sup.clone().multiplyScalar(0.83));
    const seg = new Mesh(new CylinderGeometry(0.022, 0.022, 0.14, 8), dashMat);
    seg.position.copy(p0.add(aXY.clone().multiplyScalar(0.07))); orient(seg, aXY); seg.position.z = 0.86;
    femur.add(seg);
  }

  // Camera and controls
  const target = new Vector3(0.55, -1.1, 0);
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const views = {
    ap: target.clone().add(new Vector3(0, 0, 13)),
    lat: target.clone().add(new Vector3(0.4, 11.6, 2.2)) // looking down the neck from above: anterior shift appears vertical
  };
  camera.position.copy(views.ap);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target); controls.enablePan = false; controls.minDistance = 6; controls.maxDistance = 18;
  controls.enableDamping = false; controls.update();

  let raf = 0;
  const render = () => { raf = 0; renderer.render(scene, camera); };
  const request = () => { if (!raf) raf = requestAnimationFrame(render); };
  controls.addEventListener('change', request);

  function resize() {
    const w = root.clientWidth, h = Math.round(w * (w < 400 ? 0.78 : 0.9));
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = 'auto';
    camera.aspect = w / h; camera.updateProjectionMatrix(); request();
  }
  new ResizeObserver(resize).observe(root);

  function applySlip() {
    const s = +slider.value;
    const dSup = s * 0.275 / 58;      // matches the AP schematic: Klein's line clears the epiphysis at the same slider value
    const dAnt = s * 0.0125;          // anterior displacement, best seen in the lateral view
    femur.position.copy(sup.clone().multiplyScalar(dSup)).add(new Vector3(0, 0, dAnt));
    ghost.material.opacity = Math.min(0.14, s / 60);
    request();
  }
  slider.addEventListener('input', applySlip);
  applySlip();

  function fly(to) {
    if (reduce) { camera.position.copy(to); controls.update(); request(); return; }
    const from = camera.position.clone(), t0 = performance.now(), dur = 450;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(from, to, e); controls.update(); render();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  camBtns.forEach(b => b.addEventListener('click', () => {
    camBtns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    const note = document.getElementById('v3dnote');
    if (note) note.textContent = b.dataset.cam === 'lat'
      ? 'Looking down the femoral neck: anterior is towards the bottom of the screen. The neck shifts forward relative to the head.'
      : 'Front view, as on an AP radiograph. The neck shifts upwards relative to the head.';
    fly(views[b.dataset.cam]);
  }));

  // Reveal the 3D option and make it the default view
  modeBtns.forEach(b => b.disabled = false);
  document.dispatchEvent(new Event('atlas3d-ready'));
  resize();
}
