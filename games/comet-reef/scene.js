// Comet Reef: ice, creatures and stars above a ringed planet. Every model and light is built here, in code.
import {
  Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight, PointLight, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, Points, PointsMaterial, BufferGeometry, BufferAttribute,
  BoxGeometry, SphereGeometry, CylinderGeometry, ConeGeometry, TorusGeometry, RingGeometry, IcosahedronGeometry, OctahedronGeometry, LatheGeometry, Vector2, AdditiveBlending,
} from '../three/three-games.js';
import { part, join, Particles, Pool } from '../kit/build.js';
import { lerp, random } from '../kit/util.js';
import { CHUNKS, chunkAt, rail } from './rules.js';

const box = new BoxGeometry(1, 1, 1), ball = new SphereGeometry(1, 14, 9), bead = new SphereGeometry(1, 8, 6), rod = new CylinderGeometry(1, 1, 1, 10), cone = new ConeGeometry(1, 1, 10);

// Lantern ray: a flat kite with raised wings and a trailing spine. Nose towards +z.
function rayWings() {
  const g = new BufferGeometry(), v = [], nose = [0, 0.02, 0.4], tail = [0, 0.02, -0.34], top = [0, 0.15, 0.02], low = [0, -0.07, 0];
  for (const s of [-1, 1]) { const tip = [0.62 * s, 0.15, -0.1], tri = (a, b, c) => v.push(...(s > 0 ? [a, b, c] : [a, c, b]).flat()); tri(nose, tip, top); tri(tip, tail, top); tri(nose, low, tip); tri(tip, low, tail); }
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals(); return g;
}
const rayBody = () => join([part(rayWings(), '#7a63c9'), part(ball, '#a893ea', { at: [0, 0.08, 0.06], size: [0.13, 0.09, 0.24] }), part(cone, '#5a479f', { at: [0, 0.03, -0.55], turn: [-Math.PI / 2, 0, 0], size: [0.04, 0.5, 0.03] })]);
const rayGlow = () => join([-1, 1].map((s) => part(bead, '#ffe08a', { at: [0.6 * s, 0.17, -0.1], size: [0.09, 0.09, 0.09] })).concat([-1, 1].map((s) => part(bead, '#ffffff', { at: [0.07 * s, 0.13, 0.24], size: [0.032, 0.032, 0.032] }))));
// Thorn spinner: a ring with six rods and a bright core
const thornBody = () => join([part(new TorusGeometry(0.3, 0.075, 7, 18), '#d9693f', { turn: [Math.PI / 2, 0, 0] }), ...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return part(cone, '#f2b38c', { at: [Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48], turn: [Math.PI / 2, 0, a - Math.PI / 2], size: [0.06, 0.3, 0.06] }); })]);
const thornGlow = () => part(new OctahedronGeometry(0.17), '#ffd0a6');
// Bell diver: a hollow bell with a string of beads below
const bellBody = () => join([part(new LatheGeometry([[0.02, 0.34], [0.16, 0.31], [0.25, 0.2], [0.29, 0.02], [0.4, -0.13], [0.36, -0.14], [0.24, 0], [0.2, 0.16], [0.02, 0.26]].map(([x, y]) => new Vector2(x, y)), 18), '#2fa79a'), part(new TorusGeometry(0.31, 0.025, 6, 18), '#d8f3ea', { at: [0, 0, 0], turn: [Math.PI / 2, 0, 0] }), part(new TorusGeometry(0.07, 0.025, 6, 12), '#d8f3ea', { at: [0, 0.39, 0] })]);
const bellGlow = () => join([0, 1, 2, 3].map((i) => part(bead, ['#fff3b8', '#ffd98a', '#ffbf73', '#ff9f6b'][i], { at: [0, -0.1 - i * 0.03, -0.06 - i * 0.15], size: [0.1 - i * 0.017, 0.1 - i * 0.017, 0.1 - i * 0.017] })));

const craftBody = () => join([
  part(ball, '#e9eff1', { at: [0, 0.1, 0], size: [0.2, 0.13, 0.52] }), part(cone, '#087f78', { at: [0, 0.1, -0.62], turn: [-Math.PI / 2, 0, 0], size: [0.13, 0.36, 0.09] }), part(ball, '#12354a', { at: [0, 0.2, -0.1], size: [0.1, 0.09, 0.2] }),
  ...[-1, 1].flatMap((s) => [part(box, '#b9cbd2', { at: [0.27 * s, 0.07, 0.14], turn: [0, 0.3 * s, 0.1 * s], size: [0.42, 0.045, 0.2] }), part(rod, '#087f78', { at: [0.47 * s, 0.07, 0.1], turn: [Math.PI / 2, 0, 0], size: [0.075, 0.56, 0.075] }), part(cone, '#e9eff1', { at: [0.47 * s, 0.07, -0.26], turn: [-Math.PI / 2, 0, 0], size: [0.075, 0.18, 0.075] }), part(box, '#eab292', { at: [0.12 * s, 0.24, 0.36], turn: [0.2, 0, -0.35 * s], size: [0.03, 0.2, 0.17] })]),
]);

export function makeWorld({ calm = false } = {}) {
  const scene = new Scene(), camera = new PerspectiveCamera(40, 1.6, 0.1, 120), rnd = random(41); scene.background = new Color('#0b1628');
  const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12 }), flat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1, flatShading: true, side: 2 }), light = new MeshBasicMaterial({ vertexColors: true }), plain = new MeshBasicMaterial({ color: '#ffffff' });
  scene.add(new HemisphereLight('#c9dcff', '#2a4256', 1.5)); const sun = new DirectionalLight('#fff2dc', 2.6); sun.position.set(-6, 9, 5); scene.add(sun); const rim = new DirectionalLight('#7fd3cc', 1.1); rim.position.set(5, 3, -14); scene.add(rim); const lamp = new PointLight('#7fd3cc', 5, 7, 1.6); scene.add(lamp);

  // three layers of stars, nearer ones drifting faster
  const stars = [[420, 190, 0.3, 0.5], [240, 130, 0.36, 1.3], [90, 84, 0.42, 2.6]].map(([n, wide, size, speed], j) => { const v = new Float32Array(n * 3), depth = 70; for (let i = 0; i < n; i++) { v[i * 3] = (rnd() - 0.5) * wide; v[i * 3 + 1] = -26 + j * 5 + rnd() * 46; v[i * 3 + 2] = -18 - rnd() * depth; } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(v, 3)); const o = new Points(g, new PointsMaterial({ color: ['#6f88a3', '#a8bfd4', '#e6eef5'][j], size, sizeAttenuation: true })), o2 = new Points(g, o.material); scene.add(o, o2); return { o, o2, speed, depth }; });
  // the planet's edge and its ring, far below
  const globe = new SphereGeometry(34, 56, 40), shade = new Float32Array(globe.attributes.position.count * 3), tint = new Color(), dark = new Color('#123a55');
  for (let i = 0; i < shade.length / 3; i++) { const y = globe.attributes.position.getY(i) / 34, x = globe.attributes.position.getX(i) / 34, band = 0.5 + 0.5 * Math.sin(y * 21 + Math.sin(x * 5) * 0.7); tint.set('#2c7391').lerp(dark, band * 0.75).toArray(shade, i * 3); }
  globe.setAttribute('color', new BufferAttribute(shade, 3)); const planet = new Mesh(globe, new MeshStandardMaterial({ vertexColors: true, roughness: 1 })); planet.position.set(-15, -50, -40); planet.rotation.set(0.5, 0, 0.35);
  const ring = new Group(); for (const [a, b, c, o] of [[39, 42, '#d9a58a', 0.5], [42.6, 47, '#eab292', 0.3], [47.8, 49, '#c98f74', 0.42]]) { const m = new Mesh(new RingGeometry(a, b, 72), new MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: 2, depthWrite: false })); ring.add(m); }
  ring.position.copy(planet.position); ring.rotation.set(-1.18, 0.3, 0); scene.add(planet, ring);
  // the rail
  const track = new Group(); for (let i = -26; i <= 26; i++) { const x = i * 0.25, o = new Mesh(box, null); o.position.set(x, -0.22, rail(x) + 0.05); o.rotation.y = 0.044 * x; o.scale.set(0.26, 0.03, 0.05); track.add(o); }
  const railGeo = join(track.children.map((o) => part(box, '#4fb8ae', { at: o.position.toArray(), turn: [0, o.rotation.y, 0], size: o.scale.toArray() }))), railMesh = new Mesh(railGeo, light); scene.add(railMesh);

  const ice = new Pool(new IcosahedronGeometry(0.23, 0), new MeshStandardMaterial({ color: '#ffffff', roughness: 0.18, metalness: 0.05, flatShading: true }), CHUNKS * 3);
  const foes = { ray: [new Pool(rayBody(), flat, 30), new Pool(rayGlow(), light, 30)], thorn: [new Pool(thornBody(), solid, 30), new Pool(thornGlow(), light, 30)], bell: [new Pool(bellBody(), solid, 30), new Pool(bellGlow(), light, 30)] };
  const shots = new Pool(new CylinderGeometry(0.045, 0.045, 0.5, 6), new MeshBasicMaterial({ color: '#a7fff2' }), 40), bolts = new Pool(new OctahedronGeometry(0.14), new MeshBasicMaterial({ color: '#ffb37a' }), 24);
  const sparks = new Particles(new OctahedronGeometry(1), new MeshBasicMaterial({ color: '#ffffff' }), 260), shards = new Particles(new IcosahedronGeometry(1, 0), new MeshStandardMaterial({ color: '#c6eef6', roughness: 0.2, flatShading: true }), 90);
  scene.add(ice.mesh, shots.mesh, bolts.mesh, sparks.mesh, shards.mesh, ...Object.values(foes).flat().map((p) => p.mesh));

  const craft = new Group(), hull = new Mesh(craftBody(), solid), jets = new Mesh(join([-1, 1].map((s) => part(cone, '#9ffcf0', { at: [0.47 * s, 0.07, 0.55], turn: [Math.PI / 2, 0, 0], size: [0.055, 0.4, 0.055] }))), light);
  const dome = new Mesh(new SphereGeometry(0.78, 20, 12), new MeshBasicMaterial({ color: '#7fd3cc', transparent: true, opacity: 0.16, depthWrite: false, blending: AdditiveBlending })); dome.scale.set(1, 0.6, 1.05); craft.add(hull, jets, dome); scene.add(craft);
  const comet = new Group(); comet.add(new Mesh(join([part(new IcosahedronGeometry(0.42, 1), '#f4f7ff'), part(new TorusGeometry(0.42, 0.045, 6, 20), '#d9483b', { turn: [0.2, 0.3, 0] }), part(new TorusGeometry(0.42, 0.045, 6, 20), '#d9483b', { turn: [0.2, 0.3 + Math.PI / 2, 0] })]), solid)); comet.visible = false; scene.add(comet);
  const ribbon = new Pool(ball, new MeshBasicMaterial({ color: '#ffffff' }), 14); scene.add(ribbon.mesh);
  const drops = new Pool(new OctahedronGeometry(0.34), new MeshStandardMaterial({ color: '#ffffff', emissive: '#334', roughness: 0.25, flatShading: true }), 4), halo = new Pool(new TorusGeometry(0.48, 0.035, 6, 24), plain, 4); scene.add(drops.mesh, halo.mesh);

  let shake = 0, clock = 0, aim = [0, 6.2, 8.2, -6.5], extra = 1;
  const world = {
    scene, camera, shadows: false, exposure: 1.1,
    resize(aspect) {
      // keep the whole rail in view; an upright phone looks down more steeply
      const H = aspect < 0.85 ? 4.2 : aspect < 1.25 ? 5 : 6, up = Math.max(0, Math.min(1, (1.35 - aspect) / 0.6)); aim = [0, lerp(6.2, 10.2, up), lerp(8.2, 6.4, up), lerp(-6.5, -7, up)];
      const dy = aim[1], dz = aim[2] - aim[3], n = Math.hypot(dy, dz), depth = (dy * dy + dz * aim[2]) / n; camera.aspect = aspect; camera.fov = Math.max(2 * Math.atan((H + 0.7) / depth / aspect), 0.66) * 180 / Math.PI; camera.updateProjectionMatrix(); world.place(0, 0);
    },
    place(x, y) { camera.position.set(aim[0] + x, aim[1] + y, aim[2]); camera.lookAt(x * 0.4, 0, aim[3]); },
    lighter() { sparks.share = shards.share = extra = 0.5; }, calm(on) { calm = on; },
    frame(s, mix, dt, seen) {
      clock += dt; shake = Math.max(0, shake - dt * 2.6);
      for (const e of seen) {
        if (e.t === 'down') burst(e.x, e.z, { ray: ['#a893ea', '#ffe08a'], thorn: ['#f2b38c', '#d9693f'], bell: ['#d8f3ea', '#2fa79a'] }[e.kind], e.kind === 'bell' ? 26 : 16);
        if (e.t === 'chip') burst(e.x, e.z, ['#ffffff', '#ffe9c0'], 4); if (e.t === 'mail') burst(e.x, e.z, ['#ffffff', '#ff8f7d', '#ffe08a'], 30);
        if (e.t === 'ice') shards.burst(5, () => ({ x: e.x, y: 0, z: e.z, vx: (Math.random() - 0.5) * 2.4, vy: Math.random() * 1.8, vz: (Math.random() - 0.5) * 2.4, fall: 1.5, life: 0.6, size: 0.075, spin: 5, colour: '#ffffff' }));
        if (e.t === 'hit' || e.t === 'shield' || e.t === 'landed') { shake = e.t === 'shield' ? 0.5 : 1; burst(s.x, rail(s.x), e.t === 'shield' ? ['#7fd3cc', '#ffffff'] : ['#ffb37a', '#ffffff'], 26); }
        if (e.t === 'power') burst(s.x, rail(s.x), ['#ffe08a', '#7fd3cc'], 14);
      }
      const k = calm ? 0 : shake * shake * 0.22; world.place(Math.sin(clock * 47) * k + (calm ? 0 : lerp(s.ox, s.x, mix) * 0.06), Math.cos(clock * 53) * k);
      for (const l of stars) { const z = calm ? 0 : (clock * l.speed) % l.depth; l.o.position.z = z; l.o2.position.z = z - l.depth; }

      const cx = lerp(s.ox, s.x, mix); craft.visible = s.phase !== 'over' || s.lives > 0; craft.position.set(cx, calm ? 0 : Math.sin(clock * 2) * 0.03, rail(cx)); craft.rotation.set(0, 0.044 * cx, -s.vx * 0.055); lamp.position.set(cx, 1, rail(cx) + 0.6);
      hull.visible = calm || s.safe <= 0 || Math.floor(s.safe * 5) % 2 === 0; dome.visible = s.shield; jets.scale.z = calm ? 1 : 0.85 + 0.25 * Math.sin(clock * 31);
      ice.begin(); const w = s.H / 6; for (const r of s.reefs) for (let i = 0; i < CHUNKS; i++) if (r.chunks[i]) { const [x, z] = chunkAt(s, r, i), j = i * 2.4; ice.put(x, Math.sin(j * 1.7) * 0.07, z, 0.92 * w + 0.1 * Math.sin(j), 0.95 + 0.25 * Math.sin(j * 1.3), 0.86, j, j * 1.9, j * 0.7, ['#a9e2f0', '#d3f3f8', '#7fc6dd'][i % 3]); } ice.end();
      for (const p of Object.values(foes).flat()) p.begin();
      for (const f of s.foes) {
        const x = lerp(f.ox, f.x, mix), z = lerp(f.oz, f.z, mix), [body, glow] = foes[f.kind], y = 0.1 + Math.sin(f.t * 1.7 + f.i) * 0.12, big = 1.14 + 0.25 * f.hurt; let rx = 0, ry = 0, rz = 0, sy = big;
        if (f.kind === 'ray') { rz = Math.sin(f.t * 2.2) * 0.22 + (f.x - f.ox) * 3; sy = big * (1 + 0.7 * Math.sin(f.t * 5)); } else if (f.kind === 'thorn') { ry = f.t * 2.4; rx = 0.35; } else { rx = f.mode === 'dive' ? 1.1 : 0.45 + Math.sin(f.t * 1.5) * 0.12; rz = Math.sin(f.t * 2) * 0.12; }
        body.put(x, y, z, big, sy, big, rx, ry, rz, f.hurt > 0.4 ? '#ffffff' : null); glow.put(x, y, z, big, sy, big, rx, ry, rz);
      }
      for (const p of Object.values(foes).flat()) p.end();
      shots.begin(); for (const b of s.shots) shots.put(lerp(b.ox, b.x, mix), 0.08, lerp(b.oz, b.z, mix), 1, 1, 1, Math.PI / 2, 0, b.vx * 0.055); shots.end();
      bolts.begin(); for (const b of s.bolts) bolts.put(lerp(b.ox, b.x, mix), 0.08, lerp(b.oz, b.z, mix), 1, 1, 1.9, 0, 0, clock * 9); bolts.end();
      ribbon.begin(); comet.visible = !!s.comet; if (s.comet) { const c = s.comet, x = lerp(c.ox, c.x, mix), z = lerp(c.oz, c.z, mix); comet.position.set(x, 0.25, z); comet.rotation.set(clock * 0.9, clock * 0.6, 0); for (let i = 1; i <= 14 * extra; i++) ribbon.put(x - c.dir * i * 0.27, 0.25 + Math.sin(clock * 4 - i * 0.6) * 0.03 * i, z + Math.cos(clock * 3 - i * 0.5) * 0.02 * i, 0.27 - i * 0.016, 0.27 - i * 0.016, 0.27 - i * 0.016, 0, 0, 0, i % 2 ? '#ff8f7d' : '#ffe9dc'); } ribbon.end();
      drops.begin(); halo.begin(); for (const d of s.drops) { const x = lerp(d.ox, d.x, mix), z = lerp(d.oz, d.z, mix), c = d.kind === 'rapid' ? '#ffe08a' : '#7fd3cc'; drops.put(x, 0.2, z, 1, 1, 1, 0, clock * 3, 0, c); halo.put(x, 0.2, z, 1, 1, 1, -0.9, 0, 0, c); } drops.end(); halo.end();
      sparks.frame(dt); shards.frame(dt);
    },
  };
  function burst(x, z, colours, n) { sparks.burst(n, (i) => { const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3; return { x, y: 0.1, z, vx: Math.cos(a) * v, vy: (Math.random() - 0.3) * 2.4, vz: Math.sin(a) * v, life: 0.4 + Math.random() * 0.4, size: 0.085, spin: 5, colour: colours[i % colours.length] }; }); }
  return world;
}
