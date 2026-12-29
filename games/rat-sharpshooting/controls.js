// Rat Sharpshooting: mouse, touch and keyboard. Reads as one aim and one trigger.
import { clamp } from '../kit/util.js';

export function controls({ view, phone, playing }) {
  const aim = { x: 0, y: 0 }, held = new Set(); let fire = false, speed = 0, finger = null;
  const point = (e, lift = 0) => { const r = view.getBoundingClientRect(); aim.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); aim.y = clamp(1 - ((e.clientY - lift - r.top) / r.height) * 2, -1, 1); };
  // mouse: move to aim, click to shoot. finger: tap a target, or drag the sight (it sits above the finger) and lift to shoot
  view.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { point(e); return; } if (e.pointerId !== finger?.id) return; if (finger.drag || Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > 10) { finger.drag = true; point(e, 64); } });
  view.addEventListener('pointerdown', (e) => { if (!playing()) return; if (e.pointerType === 'touch') { if (!finger) { finger = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false }; view.setPointerCapture?.(e.pointerId); } return; } if (e.button === 0) { point(e); fire = true; } });
  view.addEventListener('pointerup', (e) => { if (e.pointerId !== finger?.id) return; if (!finger.drag) point(e); finger = null; fire = playing(); });
  view.addEventListener('pointercancel', (e) => { if (e.pointerId === finger?.id) finger = null; });
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => { if (!playing() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('button')) return; if (/^Arrow/.test(e.key)) { e.preventDefault(); held.add(e.key); } else if (e.key === ' ') { e.preventDefault(); if (!e.repeat) fire = true; } });
  addEventListener('keyup', (e) => held.delete(e.key));
  return {
    read(dt) {
      const x = held.has('ArrowRight') - held.has('ArrowLeft'), y = held.has('ArrowUp') - held.has('ArrowDown');
      speed = x || y ? Math.min(1.7, speed + 4 * dt) : 0.45; const r = view.clientHeight / Math.max(1, view.clientWidth);
      if (x || y) { aim.x = clamp(aim.x + x * speed * dt * Math.min(1, r * 1.2), -1, 1); aim.y = clamp(aim.y + y * speed * dt, -1, 1); }
      const out = { x: aim.x, y: aim.y, fire, help: phone ? 0.1 : 0.03 }; fire = false; return out;
    },
    release() { held.clear(); fire = false; finger = null; speed = 0; },
  };
}
