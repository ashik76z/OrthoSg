// Comet Reef: the whole game as plain calculation. No graphics, sound or page access, so tests can play it.
// The field is seen from above and behind: x runs across, z runs away from the player (the rail is at z 0).
import { STEP, clamp, lerp, random } from '../kit/util.js';
export { STEP };
export const KINDS = { ray: { hits: 1, points: 50 }, thorn: { hits: 2, points: 100 }, bell: { hits: 3, points: 200 } };
export const SECTORS = ['wheel', 'ribbon', 'fan', 'spiral', 'gate'];
export const COMET = 500, CHUNKS = 24, REEF_Z = -3.3, POWER_TIME = 8, LIVES = 3;
const FAST = 0.13, SLOW = 0.32;

export const waveSpec = (n) => n === 1 ? { count: 10, drift: 0.14, pace: 0.78, fireEvery: 3.1, boltSpeed: 3.7, diveEvery: 8 } : n === 2 ? { count: 12, drift: 0.17, pace: 0.9, fireEvery: 2.55, boltSpeed: 4.15, diveEvery: 7.5 } : ({ count: Math.min(12 + 2 * n, 30), drift: Math.min(0.17 + 0.018 * n, 0.42), pace: Math.min(0.9 + 0.06 * n, 1.7), fireEvery: Math.max(0.5, 2.1 - 0.13 * n), boltSpeed: Math.min(4.6 + 0.25 * n, 8.5), diveEvery: Math.max(2.4, 7.5 - 0.5 * n) });
export const sectorOf = (n) => SECTORS[(n - 1) % SECTORS.length];
/** the rail bends away at its ends */
export const rail = (x) => -0.022 * x * x;

/** where creature i of n belongs in the pattern, measured from the group's centre */
export function slot(sector, i, n, t, H) {
  if (sector === 'wheel') { const inner = Math.floor(n * 0.36), out = i >= inner, k = out ? (i - inner) / (n - inner) : i / inner, a = k * Math.PI * 2 + t * (out ? 0.45 : -0.6), r = out ? 1 : 0.5; return [Math.cos(a) * r * H * 0.78, Math.sin(a) * r * 3.1]; }
  if (sector === 'ribbon') { const row = i % 2, m = Math.ceil(n / 2), x = lerp(-0.88, 0.88, m > 1 ? Math.floor(i / 2) / (m - 1) : 0.5) * H; return [x + Math.sin(t * 0.7) * 0.12 * H, Math.sin(x * 0.9 + t * 1.5) * 1.35 + (row ? 1.3 : -1.3)]; }
  if (sector === 'fan') { const arm = i % 5, k = Math.floor(i / 5), open = 0.2 + 0.2 * (0.5 + 0.5 * Math.sin(t * 0.7)), a = (arm - 2) * open, r = 1.6 + k * 0.98; return [Math.sin(a) * r * H / 5.2, Math.cos(a) * r - 4.2]; }
  if (sector === 'spiral') { const strand = i % 2, m = Math.ceil(n / 2), x = lerp(-0.88, 0.88, m > 1 ? Math.floor(i / 2) / (m - 1) : 0.5) * H; return [x, Math.sin(x * (6 / H) * 0.62 + t * 1.2 + strand * Math.PI) * 2.3]; }
  const side = i % 2 ? 1 : -1, j = Math.floor(i / 2), per = Math.ceil(n / 2), rows = Math.ceil(per / 3), gap = Math.sin(t * 0.55) * 0.4 * H, col = Math.floor(j / rows), room = side > 0 ? 0.95 * H - gap - 0.95 : 0.95 * H + gap - 0.95; // gate
  return [gap + side * (0.95 + room * col / 2), (j % rows - (rows - 1) / 2) * 1.1];
}

export function newGame(seed = 1, { aspect = 1.6, wave = 1 } = {}) {
  const s = { rnd: random(seed), wave: wave - 1, score: 0, lives: LIVES, shield: true, safe: 0, x: 0, ox: 0, vx: 0, shots: [], bolts: [], foes: [], drops: [], comet: null, cometIn: 14, power: null, powerLeft: 0, cool: 0, fired: 0, landed: 0, downed: 0, phase: 'ready', clock: 0, t: 0, seconds: 0, nextId: 1, H: 6, lastDrop: 1 };
  setView(s, aspect); s.reefs = [-0.58, 0, 0.58].map((at) => ({ at, chunks: Array.from({ length: CHUNKS }, () => true) })); nextWave(s); return s;
}
/** an upright phone sees a narrower field */
export function setView(s, aspect) { const H = aspect < 0.85 ? 4.2 : aspect < 1.25 ? 5 : 6; if (H !== s.H) { const k = H / s.H; for (const o of [s, ...s.foes, ...s.shots, ...s.bolts, ...s.drops]) { o.x *= k; o.ox = o.x; } } s.H = H; }
/** each reef is a crescent of ice, four rows deep */
export function chunkAt(s, reef, i) { const k = s.H / 6, col = i % 6, row = Math.floor(i / 6); return [reef.at * s.H + ((col - 2.5) * 0.36 + (row % 2 ? 0.09 : -0.09)) * k, REEF_Z - row * 0.3 + ((col - 2.5) ** 2) * 0.07]; }

function nextWave(s) {
  s.wave++; Object.assign(s, waveSpec(s.wave), { sector: sectorOf(s.wave), phase: 'ready', clock: 1.6, t: 0, cz: -21, bolts: [], fireIn: 2.2, diveIn: 5 });
  const bells = s.wave < 3 ? 0 : Math.min(1 + Math.floor(s.wave / 2), 7), thorns = s.wave === 1 ? 2 : s.wave === 2 ? 3 : Math.min(3 + s.wave, 12);
  s.foes = Array.from({ length: s.count }, (_, i) => { const kind = i * 7 % s.count < bells ? 'bell' : i * 7 % s.count < bells + thorns ? 'thorn' : 'ray'; const [x, z] = slot(s.sector, i, s.count, 0, s.H); return { id: s.nextId++, i, kind, hp: KINDS[kind].hits, x, z: s.cz + z, ox: x, oz: s.cz + z, mode: 'group', hurt: 0, t: s.rnd() * 6 }; });
}

/** one sixtieth of a second. input: { move -1 to 1, fire }. Returns what happened, for sound and effects. */
export function step(s, input) {
  const seen = []; if (s.phase === 'over') { for (const o of [s, ...s.shots, ...s.bolts, ...s.foes, ...s.drops]) { o.ox = o.x; o.oz = o.z; } return seen; }
  s.seconds += STEP; s.t += STEP; s.safe = Math.max(0, s.safe - STEP); s.cool = Math.max(0, s.cool - STEP);
  // the craft
  s.ox = s.x; s.vx = lerp(s.vx, clamp(input.move ?? 0, -1, 1) * 7.6 * (s.H / 6) ** 0.5, 0.22); s.x = clamp(s.x + s.vx * STEP, -s.H, s.H);
  if (s.power && (s.powerLeft -= STEP) <= 0) { s.power = null; seen.push({ t: 'spent' }); }
  if (input.fire && s.cool <= 0 && s.phase !== 'clear') {
    s.cool = s.power === 'rapid' ? FAST : SLOW; const z = rail(s.x) - 0.6;
    for (const a of s.power === 'spread' ? [-0.2, 0, 0.2] : [0]) if (s.shots.length < 40) { s.shots.push({ x: s.x, z, ox: s.x, oz: z, vx: Math.sin(a) * 17, vz: -Math.cos(a) * 17 }); s.fired++; }
    seen.push({ t: 'shot' });
  }
  if (s.phase === 'ready' && (s.clock -= STEP) <= 0) { s.phase = 'play'; seen.push({ t: 'go' }); }
  if (s.phase === 'clear' && (s.clock -= STEP) <= 0) { nextWave(s); seen.push({ t: 'wave', wave: s.wave, sector: s.sector }); }

  // the group: arrive quickly, then drift closer
  s.cz += (s.cz < -13.5 ? 5 : s.drift) * STEP;
  for (const f of s.foes) {
    f.ox = f.x; f.oz = f.z; f.t += STEP; f.hurt = Math.max(0, f.hurt - STEP * 5); const [px, pz] = slot(s.sector, f.i, s.count, s.t * s.pace, s.H), hx = px + (f.kind === 'thorn' ? Math.sin(f.t * 2.6) * 0.28 : 0), hz = s.cz + pz;
    if (f.mode === 'dive') { f.dive += STEP; f.x += clamp((s.x - f.x) * 1.5, -2.6, 2.6) * STEP + Math.cos(f.dive * 5) * 1.6 * STEP; f.z += (3 + 0.12 * s.wave) * Math.min(1, f.dive * 1.6) * STEP; if (f.z > 1.6) { f.mode = 'back'; f.z = f.oz = s.cz - 9; f.ox = f.x; } }
    else if (f.mode === 'back') { const k = Math.min(1, 2.2 * STEP); f.x = lerp(f.x, hx, k); f.z = lerp(f.z, hz, k); if (Math.hypot(f.x - hx, f.z - hz) < 0.25) f.mode = 'group'; }
    else { f.x = hx; f.z = hz; if (f.z > rail(f.x) - 0.7 && s.phase === 'play') { seen.push({ t: 'landed', x: f.x, z: f.z }); return finish(s, seen, 'landed'); } }
  }
  if (s.phase === 'play') {
    if ((s.fireIn -= STEP) <= 0 && s.foes.length) { s.fireIn = s.fireEvery * (0.7 + 0.6 * s.rnd()); const f = s.foes[Math.floor(s.rnd() * s.foes.length)]; if (f.z < -2.5 && f.z > -19 && s.bolts.length < 24) { const a = clamp((s.x - f.x) / Math.max(3, -f.z), -0.35, 0.35) * 0.7; s.bolts.push({ x: f.x, z: f.z + 0.4, ox: f.x, oz: f.z + 0.4, vx: a * s.boltSpeed, vz: s.boltSpeed }); seen.push({ t: 'bolt', x: f.x, z: f.z }); } }
    if ((s.diveIn -= STEP) <= 0) { s.diveIn = s.diveEvery; const list = s.foes.filter((f) => f.kind === 'bell' && f.mode === 'group'); if (list.length && s.cz > -14) { const f = list[Math.floor(s.rnd() * list.length)]; f.mode = 'dive'; f.dive = 0; seen.push({ t: 'dive', x: f.x, z: f.z }); } }
  }
  // the mail comet
  if (s.comet) { const c = s.comet; c.ox = c.x; c.oz = c.z; c.x += c.dir * 3.1 * STEP; c.z = -15.5 + Math.sin(c.x * 0.5) * 0.5; if (c.dir * c.x > s.H + 3) s.comet = null; }
  else if (s.phase !== 'clear' && (s.cometIn -= STEP) <= 0) { const dir = s.rnd() < 0.5 ? 1 : -1; s.comet = { dir, x: -dir * (s.H + 3), ox: -dir * (s.H + 3), z: -15.5, oz: -15.5 }; s.cometIn = 25; seen.push({ t: 'comet' }); }

  // shots going out
  s.shots = s.shots.filter((b) => {
    b.ox = b.x; b.oz = b.z; b.x += b.vx * STEP; b.z += b.vz * STEP; if (b.z < -21 || Math.abs(b.x) > s.H + 2.5) return false;
    if (strikeReef(s, b, seen)) return false;
    if (s.comet && Math.abs(b.x - s.comet.x) < 0.75 && Math.abs(b.z - s.comet.z) < 0.6) {
      const c = s.comet; s.comet = null; s.score += COMET; s.landed++; const kind = s.lastDrop++ % 2 ? 'rapid' : 'spread'; s.drops.push({ kind, x: clamp(c.x, -s.H, s.H), z: c.z, ox: c.x, oz: c.z }); seen.push({ t: 'mail', x: c.x, z: c.z, points: COMET, kind }); return false;
    }
    const f = s.foes.find((q) => Math.abs(b.x - q.x) < 0.5 && Math.abs(b.z - q.z) < 0.45); if (!f) return true;
    s.landed++; f.hp--; f.hurt = 1; if (f.hp > 0) { seen.push({ t: 'chip', x: f.x, z: f.z }); return false; }
    s.foes.splice(s.foes.indexOf(f), 1); s.downed++; const points = KINDS[f.kind].points * (f.mode === 'dive' ? 2 : 1); s.score += points; seen.push({ t: 'down', kind: f.kind, x: f.x, z: f.z, points }); return false;
  });
  // bolts coming in
  s.bolts = s.bolts.filter((b) => { b.ox = b.x; b.oz = b.z; b.x += b.vx * STEP; b.z += b.vz * STEP; if (b.z > 1.4) return false; if (strikeReef(s, b, seen)) return false; if (touch(s, b, 0.5)) { hurt(s, seen); return false; } return true; });
  s.drops = s.drops.filter((d) => { d.ox = d.x; d.oz = d.z; d.z += 2.7 * STEP; if (touch(s, d, 0.85)) { s.power = d.kind; s.powerLeft = POWER_TIME; seen.push({ t: 'power', kind: d.kind }); return false; } return d.z < 1.6; });
  for (const f of s.foes) if (f.mode === 'dive') { if (strikeReef(s, f, seen)) { /* a diving bell ploughs through ice */ } if (touch(s, f, 0.75) && s.safe <= 0) { f.mode = 'back'; f.z = f.oz = s.cz - 9; hurt(s, seen); } }

  if (s.phase !== 'over' && s.lives <= 0) return finish(s, seen, 'lives');
  if (s.phase === 'play' && !s.foes.length) {
    const bonus = 100 * s.wave; s.score += bonus; s.phase = 'clear'; s.clock = 2.4; s.bolts = []; s.shield = true;
    for (const r of s.reefs) { let grow = CHUNKS / 4; for (let i = 0; i < CHUNKS && grow; i++) if (!r.chunks[i]) { r.chunks[i] = true; grow--; } }
    seen.push({ t: 'clear', wave: s.wave, bonus });
  }
  return seen;
}
const touch = (s, o, w) => Math.abs(o.x - s.x) < w && Math.abs(o.z - rail(s.x)) < 0.45;
function strikeReef(s, b, seen) {
  if (b.z > REEF_Z + 0.75 || b.z < REEF_Z - 1.3) return false; const k = s.H / 6;
  for (const r of s.reefs) { if (Math.abs(b.x - r.at * s.H) > 1.4 * k) continue; for (let i = 0; i < CHUNKS; i++) { if (!r.chunks[i]) continue; const [x, z] = chunkAt(s, r, i); if (Math.abs(b.x - x) < 0.2 * k && Math.abs(b.z - z) < 0.2) { r.chunks[i] = false; seen.push({ t: 'ice', x, z }); return true; } } }
  return false;
}
function hurt(s, seen) {
  if (s.safe > 0 || s.phase === 'over') return; s.safe = 1.7;
  if (s.shield) { s.shield = false; seen.push({ t: 'shield' }); } else { s.lives--; s.power = null; seen.push({ t: 'hit', lives: s.lives }); }
}
function finish(s, seen, why) { s.phase = 'over'; seen.push({ t: 'over', why, score: s.score, wave: s.wave, downed: s.downed, accuracy: s.fired ? Math.round(100 * Math.min(1, s.landed / s.fired)) : 0 }); return seen; }

/** a steady pilot, used by the self-check and the tests: dodge what is close, otherwise line up a shot */
export function demo(s, _aim, skill = 0.7) {
  let push = 0;
  for (const b of [...s.bolts, ...s.foes.filter((f) => f.mode === 'dive')]) { const away = s.x - b.x, soon = -b.z / (b.vz ?? 3.5); if (soon > 0 && soon < 0.35 + 0.4 * skill && Math.abs(away) < 1.05) push += (away >= 0 ? 1 : -1) * (1.2 - Math.abs(away)); }
  if (Math.abs(s.x) > s.H - 0.3 && push * s.x > 0) push = -push;
  let to = s.drops[0]?.x, near = Infinity;
  if (to === undefined) for (const f of s.foes) { const x = f.x + (f.x - f.ox) * 60 * (-f.z / 17), d = Math.abs(x - s.x) + (f.z + 20) * -0.12; if (Math.abs(x) <= s.H && d < near) { near = d; to = x; } }
  const go = to === undefined ? 0 : clamp((to - s.x) * 2.2, -1, 1), clear = !s.reefs.some((r) => r.chunks.some((on, i) => on && Math.abs(chunkAt(s, r, i)[0] - s.x) < 0.24));
  return { x: 0, y: 0, move: Math.abs(push) > 0.15 ? Math.sign(push) : go, fire: clear || s.t % 4 < 1 };
}
