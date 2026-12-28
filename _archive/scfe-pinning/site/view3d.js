// OrthoSG SCFE pinning simulator: optional 3D view, loaded only when asked for.
// The bones are the same shapes, in the same places, as in the simulated views (film.js). Without them it shows a plain sphere and cylinder.
import { stage, webglOK } from "/games/assets/vendor/stage3d.js";

export function mount(host, P, bones) {
  if (!webglOK()) { host.hidden = false; host.classList.add('pn-3d-msg'); host.textContent = "This device has no WebGL, so the 3D view is off. The two flat views show everything you need."; return; }
  host.hidden = false;
  const S3 = stage(host, { target: [0, 1.4, 0], dist: 5, yaw: 0.9, pitch: 0.35 }), { THREE, scene } = S3;
  const k = 1 / 30, g = new THREE.Group(); g.position.set(0, 1.4, 0); scene.add(g);
  const bone = new THREE.MeshStandardMaterial({ color: 0xe8dfcf, roughness: 0.6, transparent: true, opacity: 0.38, depthWrite: false });
  const physMat = new THREE.MeshStandardMaterial({ color: 0x6fb3a8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 });
  const F = window.OSG_PINFILM, real = (s) => { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.BufferAttribute(s.pos, 3)); q.setAttribute("normal", new THREE.BufferAttribute(s.nor, 3)); q.setIndex(new THREE.BufferAttribute(s.idx, 1)); return q; };
  const headMat = bone.clone(); headMat.color.set(0xf0c98a); headMat.opacity = 0.42; bone.opacity = bones ? 0.55 : 0.38;
  const head = new THREE.Mesh(bones ? real(bones.epi) : new THREE.SphereGeometry(P.R * k, 48, 32), bones ? headMat : bone); g.add(head);
  const neck = new THREE.Mesh(bones ? real(bones.femur) : new THREE.CylinderGeometry(P.NECK_R * k, P.NECK_R * k, 1, 32, 1, true), bone); g.add(neck);
  if (bones) { head.scale.setScalar(k); neck.scale.setScalar(k); }
  const physis = new THREE.Mesh(new THREE.CircleGeometry(Math.sqrt(P.R * P.R - P.PHYSIS * P.PHYSIS) * k, 48), physMat); g.add(physis);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * k, 0.9 * k, 1, 12), new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.9, roughness: 0.25 })); g.add(wire);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(2 * k, 16, 12), new THREE.MeshStandardMaterial({ color: 0x7fd18b })); g.add(tip);
  const up = new THREE.Vector3(0, 1, 0), V = (p) => new THREE.Vector3(p.x * k, p.y * k, p.z * k);
  function between(mesh, a, b) { const d = new THREE.Vector3().subVectors(b, a); mesh.scale.set(1, d.length(), 1); mesh.position.copy(a).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(up, d.normalize()); }
  function update({ S, sc }) {
    const a = P.neckAxis(S.cas.slip), L = (P.ENTRY_X + 14) / a.x;
    if (bones) { const p = F.place(P.neckAxis, S.cas.slip); head.rotation.y = -p.turn * Math.PI / 180; neck.position.set(...p.shift.map((v) => v * k)); }
    else between(neck, new THREE.Vector3(), V({ x: a.x * L, y: a.y * L, z: a.z * L }));
    physis.position.copy(V({ x: a.x * P.PHYSIS, y: a.y * P.PHYSIS, z: a.z * P.PHYSIS }));
    physis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(a.x, a.y, a.z));
    const w = P.wire(S), back = { x: w.entry.x - w.dir.x * 16, y: w.entry.y - w.dir.y * 16, z: w.entry.z - w.dir.z * 16 };
    between(wire, V(back), V(sc.tip)); tip.position.copy(V(sc.tip));
    tip.material.color.set(sc.penetrated ? 0xe5534b : 0x7fd18b);
  }
  document.addEventListener("osg-pin-change", (e) => update(e.detail));
  const P0 = window.__osgPinLast; if (P0) update(P0);
}
