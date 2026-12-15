// OrthoSG Arcade shared 3D stage: renderer, studio lighting, soft-shadow table, drag-to-orbit camera.
import * as THREE from "three";
import { RoomEnvironment } from "./RoomEnvironment.js";

export function webglOK() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}

export function stage(host, { target = [0, 0, 0], dist = 6, yaw = 0.6, pitch = 0.45, fov = 35, table = 0x2a3a37 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = "none";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101820);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(fov, 1, 0.05, 100);
  const key = new THREE.DirectionalLight(0xfff3e6, 2.2);
  key.position.set(3, 6, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6;
  key.shadow.camera.left = key.shadow.camera.bottom = -4; key.shadow.camera.right = key.shadow.camera.top = 4; key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd9ff, 0.7); rim.position.set(-4, 3, -3); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xf2efe9, 0x1c2624, 0.35));
  // draped table: low-frequency cloth folds via vertex displacement
  const tg = new THREE.PlaneGeometry(14, 14, 120, 120);
  const p = tg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.025 * Math.sin(x * 1.7 + Math.sin(y * 0.9)) + 0.015 * Math.sin(y * 2.3 + x * 0.4)); }
  tg.computeVertexNormals();
  const cloth = new THREE.Mesh(tg, new THREE.MeshPhysicalMaterial({ color: table, roughness: 0.92, sheen: 1, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x6f8f88) }));
  cloth.rotation.x = -Math.PI / 2; cloth.receiveShadow = true; scene.add(cloth);
  const orbit = { yaw, pitch, dist, target: new THREE.Vector3(...target), drag: null, auto: !matchMedia("(prefers-reduced-motion: reduce)").matches };
  function place() {
    const cp = Math.cos(orbit.pitch);
    cam.position.set(orbit.target.x + orbit.dist * Math.sin(orbit.yaw) * cp, orbit.target.y + orbit.dist * Math.sin(orbit.pitch), orbit.target.z + orbit.dist * Math.cos(orbit.yaw) * cp);
    cam.lookAt(orbit.target);
  }
  const el = renderer.domElement;
  el.addEventListener("pointerdown", e => { orbit.drag = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch, moved: false }; });
  addEventListener("pointermove", e => { const d = orbit.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 6) d.moved = true;
    orbit.yaw = d.yaw - dx * 0.008; orbit.pitch = Math.max(0.05, Math.min(1.35, d.pitch + dy * 0.006)); place(); });
  addEventListener("pointerup", () => { setTimeout(() => (orbit.drag = null), 0); });
  function resize() { const w = host.clientWidth, h = host.clientHeight; renderer.setSize(w, h, false); el.style.width = w + "px"; el.style.height = h + "px"; cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(host); resize(); place();
  let running = true, last = performance.now(), cbs = [];
  document.addEventListener("visibilitychange", () => { running = !document.hidden; last = performance.now(); if (running) requestAnimationFrame(loop); });
  function loop(now) { if (!running) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; cbs.forEach(f => f(dt, now)); renderer.render(scene, cam); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  const ray = new THREE.Raycaster();
  function pick(e, objs) { const r = el.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam); return ray.intersectObjects(objs, true)[0] || null; }
  function view(y, pt, d) { orbit.yaw = y; orbit.pitch = pt; if (d) orbit.dist = d; place(); }
  return { THREE, renderer, scene, cam, orbit, place, onFrame: f => cbs.push(f), pick, view, el };
}

// Soft skin material for manikin-style anatomy.
export function skin(THREE, color = 0xe2b49a) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffd9c7), clearcoat: 0.08, clearcoatRoughness: 0.6 });
}
