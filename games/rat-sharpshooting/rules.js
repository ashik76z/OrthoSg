// Rat Sharpshooting: the whole game as plain calculation. No graphics, sound or page access, so tests can play it.
// Distances are in metres. The player stands at x 0, looking along -z. Aim runs from -1 to 1 across and up the view.
import { STEP, clamp, random } from '../kit/util.js';
export { STEP };
export const WAVE_TIME = 30, COOLDOWN = 0.25, EYE = 1.55, LAST_WAVE = 10;
// three shelves, near to far. y is their height on a wide screen, tall on an upright phone, where they spread out to use the space
export const SHELVES = [{ z: -4.6, y: 0.3, tall: -0.3 }, { z: -6.5, y: 1.05, tall: 1 }, { z: -8.4, y: 1.85, tall: 2.35 }];
export const POINTS = { standard: 100, fast: 200, bonus: 500 };
export const KINDS = { crate: [0.66, 0.6], tin: [0.46, 0.5], books: [0.62, 0.36], drum: [0.62, 0.46] };
const EDGE = 3.4, BODY = [0.36, 0.24], RISE = 0.24, COVER_FRONT = 0.34;

export const waveSpec = (n) => ({ need: n <= LAST_WAVE ? 6 + 2 * n : 16 + n, view: Math.min(2 + Math.floor((n - 1) / 2), 6), speed: Math.min(1.2 * 1.08 ** (n - 1), 2.4), fast: Math.min(0.1 + 0.04 * (n - 1) + ([4, 7].includes(n) ? 0.12 : 0), 0.4), theme: n === LAST_WAVE ? 'Final wave' : [4, 7].includes(n) ? 'Fast lane' : [5, 9].includes(n) ? 'Bonus crossing' : '' });
export const multiplier = (run) => (run >= 14 ? 4 : run >= 8 ? 3 : run >= 4 ? 2 : 1);
/** how much the view takes in: a narrow phone sees less width, so the gallery narrows with it */
export function lens(aspect) { const v = clamp(0.46 / aspect, Math.tan(23 * Math.PI / 180), 0.82); return { v, h: v * aspect }; }

export function newGame(seed = 1, { aspect = 1.6, wave = 1 } = {}) {
  const s = { rnd: random(seed), wave: clamp(Math.trunc(wave) || 1, 1, LAST_WAVE) - 1, score: 0, run: 0, bestRun: 0, shots: 0, hits: 0, phase: 'ready', clock: 0, time: WAVE_TIME, rats: [], covers: [], cool: 0, nextId: 1, waveRun: 0, waveShots: 0, waveHits: 0, seconds: 0 };
  setView(s, aspect); nextWave(s); return s;
}
export function setView(s, aspect) {
  s.lens = lens(aspect);
  const up = clamp((s.lens.v - 0.44) / 0.3, 0, 1); s.shelf = SHELVES.map((d) => d.y + (d.tall - d.y) * up);
  s.limit = SHELVES.map((d) => Math.min(EDGE, s.lens.h * -d.z));
  for (const c of s.covers) place(s, c);
}
function place(s, c) { const L = s.limit[c.shelf], k = clamp(L / EDGE, 0.7, 1), [w, h] = KINDS[c.kind]; c.x = c.at * L; c.w = w * k; c.h = h * k; }

function nextWave(s) {
  s.wave++; Object.assign(s, waveSpec(s.wave), { phase: 'ready', clock: 1.4, time: WAVE_TIME, rats: [], waveShots: 0, waveHits: 0, waveRun: s.run, spawnIn: 0, bonusAt: [5, 9].includes(s.wave) ? 4 + s.rnd() * 4 : 8 + s.rnd() * 14, bonusDone: false });
  const names = Object.keys(KINDS); s.covers = [];
  SHELVES.forEach((_, shelf) => {
    for (const at of shelf ? [-0.62, 0, 0.62] : [-0.5, 0.45]) {
      const c = { shelf, at: at + (s.rnd() - 0.5) * 0.2, kind: shelf === 2 ? ['tin', 'books'][Math.floor(s.rnd() * 2)] : names[Math.floor(s.rnd() * 4)] };
      place(s, c); s.covers.push(c);
    }
  });
}

function spawn(s, kind) {
  const dir = s.rnd() < 0.5 ? 1 : -1, shelf = kind === 'bonus' ? 2 : Math.floor(s.rnd() * 3), edge = s.limit[shelf] + 0.45;
  const speed = kind === 'bonus' ? (2 * edge) / 4.2 : kind === 'fast' ? s.speed * 2 : s.speed * (0.85 + s.rnd() * 0.3);
  const r = { id: s.nextId++, kind, shelf, dir, x: -dir * edge, ox: -dir * edge, speed, wait: 0, stops: [], age: 0 };
  // a fast rat stops beside each cover, on the open side, so it can be seen
  if (kind === 'fast') r.stops = s.covers.filter((c) => c.shelf === shelf).map((c) => c.x - dir * (c.w / 2 + 0.16)).sort((a, b) => dir * (a - b));
  s.rats.push(r);
}

/** what the player would hit: the nearest rat or cover along the line of sight */
export function trace(s, ax, ay, help = 0) {
  const things = [...s.covers.map((c) => ({ c, d: -SHELVES[c.shelf].z - COVER_FRONT })), ...s.rats.map((r) => ({ r, d: -SHELVES[r.shelf].z }))].sort((a, b) => a.d - b.d);
  let blocked = null;
  for (const { c, r, d } of things) {
    const x = ax * s.lens.h * d, y = EYE + ay * s.lens.v * d;
    if (c) { if (Math.abs(x - c.x) < c.w / 2 && y > s.shelf[c.shelf] && y < s.shelf[c.shelf] + c.h) { blocked = { kind: 'cover', x, y, z: -d }; break; } continue; }
    if (Math.abs(r.x) > s.limit[r.shelf] + 0.1) continue;
    if (((x - r.x) / (BODY[0] + help)) ** 2 + ((y - s.shelf[r.shelf] - RISE) / (BODY[1] + help)) ** 2 < 1) return { kind: 'rat', rat: r, x: r.x, y: s.shelf[r.shelf] + RISE, z: -d };
  }
  return blocked ?? { kind: 'wall', x: ax * s.lens.h * 9.2, y: EYE + ay * s.lens.v * 9.2, z: -9.2 };
}

/** one sixtieth of a second. input: { x, y, fire, help }. Returns what happened, for sound and effects. */
export function step(s, input) {
  const seen = []; s.seconds += STEP; s.cool = Math.max(0, s.cool - STEP);
  for (const r of s.rats) r.ox = r.x;
  if (s.phase === 'over') return seen;
  if (s.phase === 'ready') { if ((s.clock -= STEP) <= 0) { s.phase = 'play'; seen.push({ t: 'go' }); } return seen; }
  if (s.phase === 'clear') { move(s); if ((s.clock -= STEP) <= 0) {
    if (s.wave >= LAST_WAVE) { s.phase = 'over'; seen.push({ t: 'over', won: true, score: s.score, wave: s.wave, accuracy: s.shots ? Math.round(100 * s.hits / s.shots) : 0, run: s.bestRun }); }
    else { nextWave(s); seen.push({ t: 'wave', wave: s.wave, need: s.need, theme: s.theme }); }
  } return seen; }

  s.time = Math.max(0, s.time - STEP); move(s);
  s.spawnIn -= STEP;
  if (s.spawnIn <= 0 && s.rats.filter((r) => r.kind !== 'bonus').length < s.view) { spawn(s, s.rnd() < s.fast ? 'fast' : 'standard'); s.spawnIn = 0.35; }
  if (!s.bonusDone && WAVE_TIME - s.time >= s.bonusAt) { s.bonusDone = true; spawn(s, 'bonus'); seen.push({ t: 'bonus' }); }

  if (input.fire && s.cool <= 0) {
    s.cool = COOLDOWN; s.shots++; s.waveShots++;
    const at = trace(s, input.x, input.y, input.help ?? 0.03);
    seen.push({ t: 'shot', at });
    if (at.kind === 'rat') {
      s.rats.splice(s.rats.indexOf(at.rat), 1); s.hits++; s.waveHits++; s.run++; s.bestRun = Math.max(s.bestRun, s.run); s.waveRun = Math.max(s.waveRun, s.run);
      const by = multiplier(s.run), points = POINTS[at.rat.kind] * by; s.score += points;
      seen.push({ t: 'hit', rat: at.rat, points, by, at });
      if (s.waveHits >= s.need) {
        const accuracy = Math.round(100 * s.waveHits / s.waveShots), spare = Math.floor(s.time);
        s.score += spare * 10 + accuracy * 10; s.phase = 'clear'; s.clock = 2.6;
        seen.push({ t: 'clear', wave: s.wave, accuracy, spare, bonus: spare * 10 + accuracy * 10, run: s.waveRun });
        return seen;
      }
    } else { if (s.run >= 4) seen.push({ t: 'lost' }); s.run = 0; seen.push({ t: 'miss', at }); }
  }
  if (s.time <= 0) { s.phase = 'over'; seen.push({ t: 'over', score: s.score, wave: s.wave, accuracy: s.shots ? Math.round(100 * s.hits / s.shots) : 0, run: s.bestRun }); }
  return seen;
}

function move(s) {
  for (const r of s.rats) {
    r.age += STEP;
    if (r.wait > 0) { r.wait -= STEP; continue; }
    const before = r.x; r.x += r.dir * r.speed * STEP;
    if (r.stops.length && r.dir * (r.x - r.stops[0]) >= 0) { if (r.dir * (before - r.stops[0]) <= 0) { r.x = r.stops[0]; r.wait = 0.6; } r.stops.shift(); }
  }
  s.rats = s.rats.filter((r) => r.dir * r.x < s.limit[r.shelf] + 0.45);
}

/** a steady player, used by the self-check and the tests. skill 0 to 1 sets how fast it moves the sight. */
export function demo(s, aim, skill = 0.6) {
  let to = null, near = Infinity;
  for (const r of s.rats) {
    const d = -SHELVES[r.shelf].z, lead = r.wait > 0 ? 0 : r.dir * r.speed * STEP;
    const x = (r.x + lead) / (s.lens.h * d), y = (s.shelf[r.shelf] + RISE - EYE) / (s.lens.v * d);
    if (Math.abs(x) > 0.96 || trace(s, x, y).kind !== 'rat') continue;
    const far = Math.hypot((x - aim.x) * s.lens.h / s.lens.v, y - aim.y); if (far < near) { near = far; to = { x, y }; }
  }
  if (!to) return { x: aim.x, y: aim.y, fire: false };
  const go = Math.min(1, ((0.6 + 3 * skill) * STEP) / Math.max(near, 1e-6)), x = aim.x + (to.x - aim.x) * go, y = aim.y + (to.y - aim.y) * go;
  return { x, y, fire: go === 1 && s.phase === 'play' && s.cool <= 0 };
}
