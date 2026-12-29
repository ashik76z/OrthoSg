// Comet Reef: arrow keys or A and D with Space, and three buttons for thumbs. Several can be held at once.
export function controls({ playing }) {
  const keys = new Set(), thumbs = new Map(); let tapped = false;
  const NAMES = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', ' ': 'fire' };
  addEventListener('keydown', (e) => { const n = NAMES[e.key.toLowerCase()]; if (!n || !playing() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('button')) return; e.preventDefault(); if (n === 'fire') tapped = true; keys.add(n); });
  addEventListener('keyup', (e) => keys.delete(NAMES[e.key.toLowerCase()]));
  for (const b of document.querySelectorAll('[data-hold]')) {
    const off = (e) => { thumbs.delete(e.pointerId); if (![...thumbs.values()].includes(b.dataset.hold)) b.classList.remove('down'); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!playing()) return; b.setPointerCapture?.(e.pointerId); thumbs.set(e.pointerId, b.dataset.hold); b.classList.add('down'); if (b.dataset.hold === 'fire') tapped = true; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const on = (n) => keys.has(n) || [...thumbs.values()].includes(n);
  return {
    read() { const out = { move: on('right') - on('left'), fire: on('fire') || tapped }; tapped = false; return out; },
    release() { keys.clear(); thumbs.clear(); tapped = false; for (const b of document.querySelectorAll('[data-hold]')) b.classList.remove('down'); },
  };
}
