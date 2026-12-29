// Opens a game's real page under Node, with its own scripts and a hand-driven clock, so tests can press buttons and keys.
// Pictures are not drawn (#layout). Layout, 3D and sound need a real browser.
import { readFileSync } from "node:fs";
import { parse, Ev } from "../parallax/fakedom.mjs";

// the page's modules are shared between openings in one test file, so its sound is too
const heard = [];
export async function openPage(slug, { hash = "#layout", w = 375, h = 560, touch = false, store = {} } = {}) {
  const doc = parse(readFileSync(`games/${slug}/index.html`, "utf8")), win = { _l: {}, _isWindow: true }, timers = new Map(); let clock = 1000, frame = null, n = 1;
  const E = Object.getPrototypeOf(doc.createElement("div"));
  E.replaceChildren ??= function (...k) { this.textContent = ""; this.append(...k); };
  for (const [k, v] of [["clientWidth", w], ["clientHeight", h]]) if (!(k in E)) Object.defineProperty(E, k, { get() { return this._size?.[k] ?? v; } });
  doc.getElementById("view")._w = w; doc.getElementById("view")._h = h; doc.hidden = false; doc.scrollingElement = { scrollWidth: w }; doc.defaultView = win;
  const audio = { state: "running", currentTime: 0, sampleRate: 100, destination: {}, resume: async () => { audio.state = "running"; }, suspend: async () => { audio.state = "suspended"; } };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; } }), node = () => ({ connect() {}, start() { heard.push(1); }, stop() {}, gain: param(), frequency: param() });
  Object.assign(audio, { createGain: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node, createDynamicsCompressor: node, createBuffer: () => ({ getChannelData: () => new Float32Array(100) }) });
  let made = 0; win.AudioContext = function () { made++; return audio; };
  win.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const on = (t, f) => (win._l[t] ||= []).push(f), fire = (t, e = {}) => { const ev = Object.assign(new Ev(t), { stopImmediatePropagation() { this._halt = true; }, target: doc.body }, e); for (const f of win._l[t] ?? []) { f(ev); if (ev._halt) break; } return ev; };
  const globals = { window: win, document: doc, location: { hash, hostname: "www.orthosg.org" }, addEventListener: on, matchMedia: (q) => ({ matches: /coarse/.test(q) ? touch : false, addEventListener() {} }), devicePixelRatio: 1, innerWidth: w, innerHeight: h,
    ResizeObserver: class { observe() {} disconnect() {} }, requestAnimationFrame: (f) => { frame = f; return n++; }, cancelAnimationFrame: () => { frame = null; }, setTimeout: (f, ms) => { timers.set(n, { f, at: clock + ms }); return n++; }, clearTimeout: (id) => timers.delete(id) };
  const before = {}; for (const [k, v] of Object.entries(globals)) { before[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); }
  const now = performance.now; performance.now = () => clock;
  await import(`../../games/${slug}/main.js?page=${Math.random()}`);
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
  await settle();
  return {
    doc, store, heard, sounds: () => made, $: (id) => doc.getElementById(id), text: (id) => doc.getElementById(id).textContent, open: (id) => !doc.getElementById(id).hidden,
    press: async (name) => { const b = doc.querySelectorAll(`[data-do="${name}"]`).find((x) => { for (let p = x; p && p.nodeType === 1; p = p.parentNode) if (p.hidden) return false; return true; }); if (!b) throw new Error(`no visible button: ${name}`); b.click(); await settle(); },
    key: (key, extra) => fire("keydown", { key, ...extra }), up: (key) => fire("keyup", { key }), fire,
    point: (type, x, y, extra = {}) => { const v = doc.getElementById("view"); v.dispatchEvent(Object.assign(new Ev(type), { clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: "mouse" }, extra)); },
    async run(seconds, fps = 60) { for (let i = 0; i < seconds * fps; i++) { clock += 1000 / fps; for (const [id, t] of [...timers]) if (t.at <= clock) { timers.delete(id); t.f(); } const f = frame; if (f) { frame = null; f(clock); } } await settle(); },
    moving: () => frame !== null,
    close() { performance.now = now; for (const [k, d] of Object.entries(before)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]; },
  };
}
