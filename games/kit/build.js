// Builds models from simple shapes in code: every shape carries its own colour, and one model is one mesh.
import { BufferAttribute, BufferGeometry, Color, InstancedMesh, DynamicDrawUsage, Matrix4, Object3D, Quaternion, Euler, Vector3 } from '../three/three-games.js';

const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), k = new Vector3(), tint = new Color();
/** one coloured shape, moved into place. at: position, turn: radians, size: scale */
export function part(shape, colour, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = {}) {
  const g = shape.index ? shape.toNonIndexed() : shape.clone(), n = g.attributes.position.count, c = new Float32Array(n * 3);
  tint.set(colour); for (let i = 0; i < n; i++) tint.toArray(c, i * 3);
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g.applyMatrix4(m.compose(p.fromArray(at), q.setFromEuler(e.fromArray(turn)), k.fromArray(size)));
}
/** join shapes into one geometry, so a whole model costs one draw */
export function join(parts) {
  const out = new BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3]]) {
    const all = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0)); let at = 0;
    for (const g of parts) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new BufferAttribute(all, size));
  }
  for (const g of parts) g.dispose();
  out.computeBoundingSphere(); return out;
}

/** a fixed number of copies of one shape. Nothing is created while playing. */
export class Pool {
  constructor(geometry, material, count) {
    this.mesh = new InstancedMesh(geometry, material, count); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0; this.max = count; this.o = new Object3D();
    this.colour = new Color(1, 1, 1); for (let i = 0; i < count; i++) this.mesh.setColorAt(i, this.colour);
  }
  begin() { this.mesh.count = 0; return this; }
  put(x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, colour = null) {
    if (this.mesh.count >= this.max) return; const o = this.o, i = this.mesh.count++;
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
    if (colour) this.mesh.setColorAt(i, this.colour.set(colour));
  }
  end() { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

/** particles that fly, fall, spin and shrink */
export class Particles {
  constructor(geometry, material, count) { this.pool = new Pool(geometry, material, count); this.mesh = this.pool.mesh; this.all = Array.from({ length: count }, () => ({ life: 0 })); this.next = 0; this.share = 1; }
  burst(n, make) { for (let i = 0; i < Math.ceil(n * this.share); i++) { const b = this.all[this.next]; this.next = (this.next + 1) % this.all.length; Object.assign(b, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, life: 1, full: 1, size: 0.1, spin: 6, colour: '#fff' }, make(i)); b.full = b.life; b.turn = i * 1.7; } }
  frame(dt) {
    this.pool.begin();
    for (const b of this.all) {
      if (b.life <= 0) continue; b.life -= dt; if (b.life <= 0) continue;
      b.vy -= b.fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.turn += b.spin * dt;
      const s = b.size * Math.min(1, 2 * b.life / b.full); this.pool.put(b.x, b.y, b.z, s, s, s, b.turn, b.turn * 0.7, b.turn * 0.4, b.colour);
    }
    this.pool.end();
  }
}
