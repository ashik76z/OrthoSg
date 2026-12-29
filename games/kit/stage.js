// The 3D picture: one renderer in the page's stage. It lowers its own resolution when a device falls behind.
import { WebGLRenderer, SRGBColorSpace, ACESFilmicToneMapping, PCFShadowMap } from '../three/three-games.js';

export function makeStage(host, world, { touch = false } = {}) {
  const renderer = new WebGLRenderer({ antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = world.exposure ?? 1.1;
  renderer.shadowMap.enabled = !touch && !!world.shadows; renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement, steps = [...new Set([Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.5), 1])];
  let level = 0, slow = 0, lost = null;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost?.(); });
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setPixelRatio(steps[Math.min(level, steps.length - 1)]); renderer.setSize(w, h, false); world.resize(w / h); renderer.render(world.scene, world.camera); };
  host.replaceChildren(canvas); renderer.compile(world.scene, world.camera); size();
  const watch = new ResizeObserver(size); watch.observe(host);
  return {
    draw(dt) {
      renderer.render(world.scene, world.camera);
      // above 20 ms a frame for a second: step down once, then judge again
      slow = dt > 0.02 && dt < 0.25 ? slow + dt : Math.max(0, slow - dt * 2);
      if (slow > 1 && level < steps.length) { level++; slow = -1; size(); if (level === steps.length) { world.lighter?.(); renderer.shadowMap.enabled = false; world.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } }
    },
    onLost(f) { lost = f; },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, scale: renderer.getPixelRatio() }),
    end() { watch.disconnect(); renderer.dispose(); renderer.forceContextLoss(); host.replaceChildren(); },
  };
}
