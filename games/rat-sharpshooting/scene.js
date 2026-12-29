// Rat Sharpshooting: a toymaker's workshop at night. Every model and light is built here, in code.
import {
  Scene, PerspectiveCamera, Color, Fog, HemisphereLight, SpotLight, PointLight, DirectionalLight, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial,
  BoxGeometry, SphereGeometry, CylinderGeometry, ConeGeometry, TorusGeometry, PlaneGeometry, CapsuleGeometry, CircleGeometry,
} from '../three/three-games.js';
import { part, join, Particles, Pool } from '../kit/build.js';
import { lerp } from '../kit/util.js';
import { SHELVES, EYE, KINDS } from './rules.js';

const box = new BoxGeometry(1, 1, 1), ball = new SphereGeometry(1, 20, 14), rod = new CylinderGeometry(1, 1, 1, 18), cone = new ConeGeometry(1, 1, 14), bead = new SphereGeometry(1, 9, 6), pin = new CylinderGeometry(1, 1, 1, 7), pin12 = new CylinderGeometry(1, 1, 1, 12);
const TIN = {
  standard: { coat: '#6f8fae', band: '#d9e4ea', ear: '#e7a9a0', foot: '#3b4a5c' },
  fast: { coat: '#c8693a', band: '#f3c98b', ear: '#ffd9b8', foot: '#5a2d1a' },
  bonus: { coat: '#e0ab35', band: '#fff0bd', ear: '#fff3cf', foot: '#7c5a12' },
};

// a wind-up rat, nose towards +x, standing on y 0
function ratBody(kind) {
  const c = TIN[kind], list = [
    part(ball, c.coat, { at: [-0.03, 0.22, 0], size: [0.27, 0.17, 0.15] }),
    part(ball, c.coat, { at: [0.2, 0.25, 0], size: [0.14, 0.12, 0.115] }),
    part(cone, c.coat, { at: [0.33, 0.225, 0], turn: [0, 0, -Math.PI / 2], size: [0.085, 0.15, 0.08] }),
    part(bead, '#2a1d22', { at: [0.405, 0.227, 0], size: [0.026, 0.026, 0.026] }),
    part(new TorusGeometry(1, 0.09, 5, 20), c.band, { at: [-0.03, 0.22, 0], turn: [0, Math.PI / 2, 0], size: [0.152, 0.172, 0.3] }),
    part(new TorusGeometry(1, 0.07, 5, 18), c.band, { at: [0.12, 0.235, 0], turn: [0, Math.PI / 2, 0], size: [0.128, 0.142, 0.2] }),
  ];
  for (const z of [-1, 1]) {
    list.push(part(rod, c.coat, { at: [0.15, 0.375, 0.075 * z], turn: [Math.PI / 2, 0, 0.15], size: [0.072, 0.022, 0.072] }), part(rod, c.ear, { at: [0.152, 0.375, 0.088 * z], turn: [Math.PI / 2, 0, 0.15], size: [0.05, 0.02, 0.05] }),
      part(bead, '#fdfdf6', { at: [0.262, 0.282, 0.076 * z], size: [0.034, 0.038, 0.026] }), part(bead, '#14202c', { at: [0.277, 0.284, 0.094 * z], size: [0.017, 0.021, 0.013] }));
    for (const y of [-0.012, 0.012]) list.push(part(pin, c.band, { at: [0.38, 0.212 + y, 0.055 * z], turn: [Math.PI / 2, 0.35 * z, 0], size: [0.004, 0.11, 0.004] }));
  }
  // a curled wire tail, drawn as short links along a curve
  const curve = (t) => [-0.28 - 0.3 * t, 0.17 + 0.2 * t * t + 0.035 * Math.sin(t * 9)];
  for (let i = 0; i < 10; i++) { const [x, y] = curve(i / 10), [u, v] = curve((i + 1) / 10); list.push(part(pin, c.band, { at: [(x + u) / 2, (y + v) / 2, 0], turn: [0, 0, Math.atan2(v - y, u - x) + Math.PI / 2], size: [0.015, Math.hypot(u - x, v - y) + 0.012, 0.015] })); }
  if (kind === 'bonus') list.push(part(rod, '#7c5a12', { at: [0.36, 0.36, 0], turn: [0, 0, -0.5], size: [0.01, 0.24, 0.01] }), part(rod, '#7c5a12', { at: [0.42, 0.42, 0], size: [0.04, 0.02, 0.04] }), part(rod, '#7c5a12', { at: [0.42, 0.33, 0], size: [0.045, 0.02, 0.045] }));
  return join(list);
}
const ratKey = () => join([part(rod, '#f2d58a', { at: [0, 0.045, 0], size: [0.014, 0.11, 0.014] }), part(new TorusGeometry(0.05, 0.017, 6, 12), '#f2d58a', { at: [-0.052, 0.135, 0] }), part(new TorusGeometry(0.05, 0.017, 6, 12), '#f2d58a', { at: [0.052, 0.135, 0] })]);
const ratFeet = (kind) => {
  const c = TIN[kind].foot;
  return kind === 'fast'
    ? join([-0.15, 0.15].flatMap((x) => [part(rod, c, { at: [x, 0.075, 0], turn: [Math.PI / 2, 0, 0], size: [0.075, 0.27, 0.075] }), part(rod, '#f3c98b', { at: [x, 0.075, 0], turn: [Math.PI / 2, 0, 0], size: [0.035, 0.285, 0.035] })]))
    : join([-0.15, 0.13].flatMap((x) => [-1, 1].map((z) => part(new CapsuleGeometry(0.032, 0.075, 2, 7), c, { at: [x, 0.07, 0.085 * z], turn: [0, 0, 0.25 * z] }))));
};

function coverModel(kind) {
  const [w, h] = KINDS[kind], d = 0.42;
  if (kind === 'crate') {
    const list = [part(box, '#7a4c2b', { at: [0, h / 2, 0], size: [w * 0.94, h * 0.94, d * 0.9] })];
    for (let i = 0; i < 4; i++) list.push(part(box, i % 2 ? '#b27844' : '#a66d3c', { at: [0, h * (0.14 + 0.24 * i), d / 2 - 0.02], size: [w, h * 0.21, 0.04] }));
    for (const x of [-1, 1]) list.push(part(box, '#8f5b32', { at: [x * w * 0.42, h / 2, d / 2 + 0.01], size: [w * 0.12, h, 0.04] }));
    list.push(part(box, '#8f5b32', { at: [0, h / 2, d / 2 + 0.008], turn: [0, 0, 0.72], size: [w * 0.98, h * 0.13, 0.03] })); return join(list);
  }
  if (kind === 'tin') return join([part(rod, '#dfe7ea', { at: [0, h / 2, 0], size: [w / 2, h, w / 2] }), part(rod, '#087f78', { at: [0, h * 0.46, 0], size: [w / 2 + 0.006, h * 0.62, w / 2 + 0.006] }), part(rod, '#f3e6c4', { at: [0, h * 0.46, 0], size: [w / 2 + 0.01, h * 0.2, w / 2 + 0.01] }), part(rod, '#b9c6cb', { at: [0, h - 0.015, 0], size: [w / 2 + 0.018, 0.04, w / 2 + 0.018] }), part(rod, '#e9b44c', { at: [0.02, h + 0.008, 0], size: [w * 0.36, 0.02, w * 0.36] })]);
  if (kind === 'books') {
    const list = [['#94462a', 0.98, 0.02], ['#2f5d7c', 0.9, -0.03], ['#d9a441', 0.95, 0.03]];
    return join(list.flatMap(([c, s, x], i) => { const t = h / 3, y = t * (i + 0.5); return [part(box, c, { at: [x, y, 0], size: [w * s, t * 0.96, d] }), part(box, '#f3ead2', { at: [x + 0.03, y, 0.012], size: [w * s - 0.04, t * 0.68, d] })]; }));
  }
  const list = [part(rod, '#a8352a', { at: [0, h / 2, 0], size: [w / 2, h * 0.86, w / 2] }), part(rod, '#f5ecd6', { at: [0, h - 0.02, 0], size: [w * 0.47, 0.04, w * 0.47] })];
  for (const y of [0.05, h - 0.05]) list.push(part(rod, '#e9c46a', { at: [0, y, 0], size: [w / 2 + 0.015, 0.06, w / 2 + 0.015] }));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; list.push(part(box, '#f5ecd6', { at: [Math.sin(a) * (w / 2 + 0.006), h / 2, Math.cos(a) * (w / 2 + 0.006)], turn: [0, a, i % 2 ? 0.5 : -0.5], size: [0.018, h * 0.72, 0.012] })); }
  return join(list);
}

function room() {
  const list = [], back = -9.35;
  for (let i = 0; i < 24; i++) list.push(part(box, ['#21405a', '#1d3950', '#254760'][i % 3], { at: [-9.6 + i * 0.83, 2.4, back], size: [0.8, 14, 0.12] }));
  list.push(part(box, '#4b2f1f', { at: [0, -0.62, -6], size: [20, 0.2, 9] }));
  // side cabinets with rounded curtains, where the rats come from on a wide screen
  for (const s of [-1, 1]) {
    list.push(part(box, '#5b3822', { at: [s * 4.35, 3, -6.3], size: [0.7, 10, 5.4] }), part(box, '#7b4e2e', { at: [s * 4.02, 3, -3.75], size: [0.24, 10, 0.3] }));
    for (let i = 0; i < 6; i++) list.push(part(pin12, i % 2 ? '#7d2f35' : '#93383d', { at: [s * (3.86 + 0.02 * (i % 2)), 3, -4.2 - i * 0.85], size: [0.13, 9, 0.36] }));
  }
  // tools and paper stars on the wall
  for (const [x, y, t] of [[-3.1, 3.55, 0.3], [-2.6, 3.7, -0.2], [2.35, 3.62, 0.15], [2.9, 3.5, -0.35]]) list.push(part(box, '#9a6a3e', { at: [x, y, -9.2], turn: [0, 0, t], size: [0.07, 0.6, 0.05] }), part(box, '#b8c4ca', { at: [x - 0.3 * Math.sin(t), y + 0.33 * Math.cos(t), -9.2], turn: [0, 0, t], size: [0.27, 0.13, 0.08] }));
  // paper bunting
  for (let i = 0; i < 15; i++) { const x = -3.6 + i * 0.515, y = 4.5 + 0.045 * (i - 7) ** 2 * 0.2; list.push(part(cone, ['#7fd3cc', '#eab292', '#f3e6c4', '#c8693a'][i % 4], { at: [x, y, -8.95], turn: [Math.PI, 0, 0], size: [0.17, 0.36, 0.02] })); }
  // the counter at the player's side
  list.push(part(box, '#8a5731', { at: [0, 0.18, -2.0], size: [9, 0.12, 0.8] }), part(box, '#5f3b22', { at: [0, -0.5, -2.3], size: [9, 1.3, 0.1] }));
  return join(list);
}

// a shelf with its front edge and posts, its top at y 0
const shelfModel = (i) => join([
  part(box, ['#b57c49', '#a56e3e', '#946136'][i], { at: [0, -0.05, 0.12], size: [8.4, 0.1, 1.15] }), part(box, '#6d4426', { at: [0, -0.16, 0.67], size: [8.4, 0.16, 0.05] }), part(box, ['#3c2a20', '#37271f', '#33241d'][i], { at: [0, -1.3, 0.35], size: [8.3, 2.4, 0.1] }),
  ...[-3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9].map((x) => part(box, '#6d4426', { at: [x, -1.3, 0.44], size: [0.09, 2.3, 0.08] })),
]);

export function makeWorld({ calm = false } = {}) {
  const scene = new Scene(), camera = new PerspectiveCamera(46, 1.6, 0.05, 40);
  scene.background = new Color('#0b1628'); scene.fog = new Fog('#0b1628', 9, 22);
  const tin = new MeshStandardMaterial({ vertexColors: true, metalness: 0.28, roughness: 0.38 }), wood = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const glow = new MeshBasicMaterial({ color: '#ffe3a1' }), sky = new MeshBasicMaterial({ color: '#28517a', fog: false }), moon = new MeshBasicMaterial({ color: '#f4efd8', fog: false });

  const still = new Mesh(room(), wood); still.receiveShadow = true; scene.add(still);
  const shelves = SHELVES.map((d, i) => { const o = new Mesh(shelfModel(i), wood); o.receiveShadow = true; o.position.set(0, d.y, d.z); scene.add(o); return o; });
  const pane = new Group(), glass = new Mesh(new PlaneGeometry(1.7, 1.25), sky), disc = new Mesh(new CircleGeometry(0.26, 28), moon); disc.position.set(0.4, 0.2, 0.01);
  const frame = new Mesh(join([[0, 0.65, 1.9, 0.1], [0, -0.65, 1.9, 0.1], [0, 0, 1.8, 0.05]].map(([x, y, w, h]) => part(box, '#c9925a', { at: [x, y, 0.03], size: [w, h, 0.08] })).concat([[-0.9, 0.1], [0, 0.05], [0.9, 0.1]].map(([x, w]) => part(box, '#c9925a', { at: [x, 0, 0.03], size: [w, 1.35, 0.08] })))), wood);
  pane.add(glass, disc, frame); pane.position.set(0, 3.62, -9.25); scene.add(pane);

  scene.add(new HemisphereLight('#bcd3ee', '#4a3524', 1.25));
  const window_ = new DirectionalLight('#8fb8ff', 0.9); window_.position.set(2, 6, -3); window_.target.position.set(-1, 0, -7); scene.add(window_, window_.target);
  const lamp = new Group(), bulb = new Mesh(new SphereGeometry(0.11, 16, 12), glow);
  const shade = new Mesh(join([part(new CylinderGeometry(0.12, 0.44, 0.3, 28, 1, true), '#0a8c84', { at: [0, -1.05, 0] }), part(rod, '#d8c9a5', { at: [0, -0.45, 0], size: [0.012, 1, 0.012] }), part(rod, '#0b5f5a', { at: [0, -0.88, 0], size: [0.13, 0.06, 0.13] })]), new MeshStandardMaterial({ vertexColors: true, side: 2, roughness: 0.5, metalness: 0.2 }));
  bulb.position.y = -1.14; lamp.add(shade, bulb); lamp.position.set(0, 4.55, -5.1); scene.add(lamp);
  const beam = new SpotLight('#ffd9a0', 130, 16, 1.05, 0.7, 1.7); beam.position.set(0, 3.9, -3.4); beam.target.position.set(0, 0.8, -7);
  beam.castShadow = true; beam.shadow.mapSize.set(1024, 1024); beam.shadow.bias = -0.0006; beam.shadow.normalBias = 0.03; beam.shadow.camera.near = 0.5; beam.shadow.camera.far = 14; scene.add(beam, beam.target);
  const front = new PointLight('#ffe9c8', 9, 8, 1.6); front.position.set(0, 2.4, -1.6); scene.add(front);

  // cover: enough of each kind for any wave
  const covers = Object.fromEntries(Object.keys(KINDS).map((k) => { const g = coverModel(k); return [k, Array.from({ length: 8 }, () => { const o = new Mesh(g, k === 'tin' || k === 'drum' ? tin : wood); o.castShadow = o.receiveShadow = true; o.visible = false; scene.add(o); return o; })]; }));
  // rats: body, key and feet move on their own
  const rats = Object.fromEntries(Object.keys(TIN).map((kind) => {
    const body = ratBody(kind), key = ratKey(), feet = ratFeet(kind);
    return [kind, Array.from({ length: kind === 'bonus' ? 2 : 7 }, () => {
      const g = new Group(), b = new Mesh(body, tin), y = new Mesh(key, tin), f = new Mesh(feet, tin); b.castShadow = true;
      y.position.set(-0.12, 0.36, 0); g.add(b, y, f); if (kind === 'bonus') { const light = new Mesh(new SphereGeometry(0.035, 10, 8), glow); light.position.set(0.42, 0.375, 0); g.add(light); }
      g.visible = false; g.scale.setScalar(1.12); scene.add(g); return { g, b, y, f };
    })];
  }));
  const falls = []; // rats that have just been hit
  const popper = new Mesh(join([part(rod, '#b57c49', { at: [0, 0, -0.18], turn: [Math.PI / 2, 0, 0], size: [0.035, 0.62, 0.035] }), part(rod, '#e9c46a', { at: [0, 0, -0.47], turn: [Math.PI / 2, 0, 0], size: [0.045, 0.05, 0.045] }), part(rod, '#e9c46a', { at: [0, 0, 0.02], turn: [Math.PI / 2, 0, 0], size: [0.045, 0.05, 0.045] }), part(rod, '#d8b48a', { at: [0, 0, -0.51], turn: [Math.PI / 2, 0, 0], size: [0.03, 0.05, 0.03] }), part(box, '#0a8c84', { at: [0, -0.06, 0.12], turn: [0.35, 0, 0], size: [0.05, 0.09, 0.3] })]), wood); popper.scale.setScalar(0.62); scene.add(popper);
  const confetti = new Particles(new BoxGeometry(1, 0.6, 0.12), new MeshStandardMaterial({ roughness: 0.6 }), 220), cogs = new Particles(new TorusGeometry(0.7, 0.3, 4, 8), new MeshStandardMaterial({ metalness: 0.5, roughness: 0.35 }), 60);
  const coil = new TorusGeometry(0.06, 0.012, 4, 10), springs = new Pool(coil, new MeshStandardMaterial({ color: '#dfe7ea', metalness: 0.5, roughness: 0.3 }), 60);
  const corks = new Pool(new CylinderGeometry(0.035, 0.028, 0.08, 10), new MeshStandardMaterial({ color: '#d8b48a', roughness: 0.9 }), 8), flying = [];
  scene.add(confetti.mesh, cogs.mesh, springs.mesh, corks.mesh);
  let kick = 0, clock = 0, shown = null;

  const world = {
    scene, camera, shadows: true, exposure: 1.15,
    resize(aspect) { const v = Math.max(Math.tan(23 * Math.PI / 180), Math.min(0.46 / aspect, 0.82)); camera.fov = 2 * Math.atan(v) * 180 / Math.PI; camera.aspect = aspect; camera.position.set(0, EYE, 0); camera.updateProjectionMatrix(); shown = null; },
    lighter() { confetti.share = cogs.share = 0.5; },
    calm(on) { calm = on; },
    /** draw the state of play. mix: how far between the last two steps; seen: what has just happened */
    frame(s, mix, dt, seen, aim) {
      clock += dt; kick = Math.max(0, kick - dt * 7);
      for (const e of seen) {
        if (e.t === 'shot') { kick = 1; flying.push({ x: e.at.x, y: e.at.y, z: e.at.z, t: 0 }); if (flying.length > 8) flying.shift(); }
        if (e.t === 'hit') hit(e, s.shelf[e.rat.shelf]); if (e.t === 'miss') confetti.burst(5, () => ({ x: e.at.x, y: e.at.y, z: e.at.z + 0.1, vx: (Math.random() - 0.5) * 1.4, vy: Math.random() * 1.2, vz: 0.6, fall: 5, life: 0.4, size: 0.035, colour: '#d8b48a' }));
      }
      if (shown !== s.wave || world.view !== s.lens) { shown = s.wave; world.view = s.lens; shelves.forEach((o, i) => { o.position.y = s.shelf[i]; }); for (const list of Object.values(covers)) for (const o of list) o.visible = false; const used = {}; for (const c of s.covers) { const o = covers[c.kind][used[c.kind] = (used[c.kind] ?? -1) + 1]; o.visible = true; o.position.set(c.x, s.shelf[c.shelf], SHELVES[c.shelf].z + 0.34); o.scale.setScalar(c.w / KINDS[c.kind][0]); } }
      for (const list of Object.values(rats)) for (const o of list) if (!falls.some((f) => f.o === o)) o.g.visible = false;
      const n = {};
      for (const r of s.rats) {
        const list = rats[r.kind]; let i = n[r.kind] ?? 0; while (i < list.length && falls.some((f) => f.o === list[i])) i++; n[r.kind] = i + 1; const o = list[i]; if (!o) continue;
        const x = lerp(r.ox, r.x, mix), y = s.shelf[r.shelf], going = r.wait <= 0 && s.phase !== 'over', beat = r.age * (r.kind === 'fast' ? 26 : 15);
        o.g.visible = true; o.g.position.set(x, y + (going ? Math.abs(Math.sin(beat)) * (r.kind === 'fast' ? 0.012 : 0.03) : 0), SHELVES[r.shelf].z); o.g.rotation.set(0, r.dir > 0 ? 0 : Math.PI, going ? Math.sin(beat) * 0.05 : 0); o.g.scale.setScalar(1.12);
        o.y.rotation.y = r.age * 7; o.f.rotation.z = r.kind === 'fast' ? 0 : going ? Math.sin(beat) * 0.12 : 0;
      }
      springs.begin();
      for (let i = falls.length - 1; i >= 0; i--) {
        const f = falls[i]; f.t += dt; const a = Math.min(1, f.t / 0.22);
        f.o.g.rotation.x = -a * 1.45; f.o.g.scale.set(1.12, 1.12 * (1 - 0.35 * a), 1.12); f.o.g.position.y = f.y + 0.03 * a; f.o.y.rotation.y += dt * 30;
        const up = Math.sin(Math.min(1, f.t / 0.55) * Math.PI) * 0.75; for (let j = 0; j < 7; j++) springs.put(f.x, f.y + 0.12 + up * j / 7, f.z + 0.05, 1, 1, 1, Math.PI / 2, 0, 0);
        if (f.t > 0.6) { f.o.g.visible = false; falls.splice(i, 1); }
      }
      springs.end();
      corks.begin(); for (let i = flying.length - 1; i >= 0; i--) { const c = flying[i]; c.t += dt / 0.09; if (c.t >= 1) { flying.splice(i, 1); continue; } corks.put(lerp(popper.position.x, c.x, c.t), lerp(popper.position.y, c.y, c.t), lerp(-1.4, c.z, c.t), 1, 1, 1, Math.PI / 2); } corks.end();
      confetti.frame(dt); cogs.frame(dt);
      const swing = calm ? 0 : Math.sin(clock * 0.9) * 0.09; lamp.rotation.z = swing; beam.position.x = swing * 5; beam.target.position.x = -swing * 7;
      popper.position.set(aim.x * s.lens.h * 0.5, EYE - s.lens.v * 1.02, -1.05 + kick * 0.09); popper.lookAt(-aim.x * s.lens.h * 6 + popper.position.x * 2, 2 * popper.position.y - (EYE + aim.y * s.lens.v * 6), 4);
    },
  };
  function hit(e, y) {
    const o = rats[e.rat.kind].find((r) => !falls.some((f) => f.o === r) && !r.g.visible) ?? rats[e.rat.kind][0], z = SHELVES[e.rat.shelf].z, x = e.rat.x, colours = [TIN[e.rat.kind].coat, TIN[e.rat.kind].band, '#7fd3cc', '#eab292'];
    o.g.visible = true; o.g.position.set(x, y, z); o.g.rotation.set(0, e.rat.dir > 0 ? 0 : Math.PI, 0); falls.push({ o, t: 0, x, y, z });
    const at = { x, y: y + 0.25, z: z + 0.1 }, many = e.rat.kind === 'bonus' ? 2 : 1;
    confetti.burst(16 * many, (i) => ({ ...at, vx: (Math.random() - 0.5) * 3.2, vy: 1.2 + Math.random() * 2.2, vz: Math.random() * 1.6, fall: 6.5, life: 0.7 + Math.random() * 0.4, size: 0.05, spin: 9, colour: colours[i % 4] }));
    cogs.burst(4 * many, () => ({ ...at, vx: (Math.random() - 0.5) * 2.4, vy: 1.5 + Math.random() * 1.8, vz: 0.8, fall: 7, life: 0.8, size: 0.06, spin: 7, colour: '#e9c46a' }));
  }
  return world;
}
