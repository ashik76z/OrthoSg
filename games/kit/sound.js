// Sound effects made in the browser. No files, no music. Silent until the player taps Play.
let ctx = null, out = null, noise = null, muted = false;
export const isMuted = () => muted;
export function setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.01); }
export function wake() {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    ctx = new Ctx(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5;
    const limit = ctx.createDynamicsCompressor(); out.connect(limit); limit.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
export const rest = () => { if (ctx?.state === 'running') ctx.suspend().catch(() => {}); };
const envelope = (gain, at, length) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + length); g.connect(out); return g; };
/** a tone that slides from one pitch to another */
export function tone({ from, to = from, length = 0.15, gain = 0.3, type = 'triangle', wait = 0 }) {
  if (!ctx || muted) return;
  const at = ctx.currentTime + wait, o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
  o.connect(envelope(gain, at, length)); o.start(at); o.stop(at + length + 0.02);
}
/** a burst of filtered noise */
export function burst({ from = 1200, to = from, length = 0.12, gain = 0.3, wait = 0 }) {
  if (!ctx || muted) return;
  const at = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; f.type = 'lowpass';
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(Math.max(40, to), at + length);
  s.connect(f); f.connect(envelope(gain, at, length)); s.start(at, Math.random() * 0.5, length + 0.02);
}
