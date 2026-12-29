// Can this browser draw 3D? Loads nothing else, so the start screen can say so before anyone taps Play.
export function canDraw() {
  try { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return false; gl.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch { return false; }
}
