// Runs a game: start screen, play, pause, end screen, sound, best score and the self-check.
// Each game supplies its rules, its scene, its controls and what to show and say. The 3D code loads only when the player taps Play.
import { STEP } from './util.js';
import * as sound from './sound.js';
import { best, record, saving, setSaving } from './best.js';
import { listen, makeCheck } from './selfcheck.js';

const $ = (id) => document.getElementById(id);
export const number = (n) => Math.round(n).toLocaleString('en-SG');

export function run(cfg) {
  const root = document.documentElement, view = $('view'), hud = $('hud'), panels = ['start', 'pause', 'end', 'check', 'none'].map((n) => $(`p-${n}`));
  const phone = matchMedia('(pointer: coarse)').matches, wish = matchMedia('(prefers-reduced-motion: reduce)');
  const layoutOnly = location.hash === '#layout'; // lets the page be tested in a browser that cannot draw 3D
  let calm = wish.matches, mode = 'start', game = null, world = null, stage = null, check = null, left = 0, last = 0, raf = 0, seen = [], endTimer = 0, aim = { x: 0, y: 0 }, asked = false;
  root.classList.toggle('gm-touch', phone);

  const ctx = { view, phone, playing: () => mode === 'play', pause: () => pause(), get game() { return game; } };
  const input = cfg.controls(ctx);

  // ---------- what is on screen ----------
  const show = (name) => { for (const p of panels) p.hidden = p.id !== `p-${name}`; hud.hidden = !['play', 'over', 'check'].includes(mode); hud.inert = mode === 'check' || mode === 'over'; };
  function set(next, panel) { mode = next; root.classList.toggle('gm-on', ['loading', 'play', 'over', 'check'].includes(mode)); root.classList.toggle('gm-live', mode === 'play'); show(panel); if (panel) $(`p-${panel}`).querySelector('[data-first]')?.focus({ preventScroll: true }); }
  const kept = {}; const put = (id, text) => { if (kept[id] !== text) { kept[id] = text; $(id).textContent = text; } };
  let toastTimer = 0;
  const toast = (text, small = '', ms = 1500) => { $('toast').innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = text; s.textContent = small; $('toast').append(b, s); $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms); };
  const say = (text) => { $('say').textContent = text; };
  const pops = Array.from({ length: 6 }, () => { const p = document.createElement('i'); p.className = 'gm-pop'; p.setAttribute('aria-hidden', 'true'); $('stage').append(p); return p; }); let popAt = 0;
  const pop = (x, y, text) => { const p = pops[popAt = (popAt + 1) % pops.length]; p.textContent = text; p.style.left = `${50 + 50 * x}%`; p.style.top = `${50 - 50 * y}%`; p.classList.remove('on'); void p.offsetWidth; p.classList.add('on'); };
  const tell = { put, toast, say, pop, sound, number };

  // ---------- the loop: the rules move in even steps, the picture follows the screen ----------
  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(Math.max((now - last) / 1000, 0), 1); last = now;
    if (check) { put('t-check', `Self-check: ${check.left()} s left`); if (check.frame(dt)) { finishCheck(); return; } }
    left += Math.min(dt, 0.25); let n = 0;
    for (; left >= STEP && n < 5; n++) {
      left -= STEP;
      const act = mode === 'check' ? cfg.rules.demo(game, aim) : input.read(STEP); aim = { x: act.x ?? 0, y: act.y ?? 0 };
      for (const e of cfg.rules.step(game, act)) { seen.push(e); if (mode !== 'check') cfg.hear?.(e, tell, game); if (e.t === 'over') over(e); }
    }
    if (n === 5) left = Math.min(left, STEP);
    world.frame(game, left / STEP, Math.min(dt, 0.05), seen, aim); seen = [];
    cfg.hud(game, tell, aim); stage.draw(dt);
  }
  const go = () => { cancelAnimationFrame(raf); last = performance.now(); left = 0; raf = requestAnimationFrame(tick); };
  const halt = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---------- start, pause, end ----------
  async function open(kind) {
    if (mode === 'loading') return; asked = false; clearTimeout(endTimer); halt();
    sound.wake(); set('loading', null); $('loading').hidden = false;
    try {
      if (!stage) {
        const [{ makeWorld }, kit] = await Promise.all([cfg.load(), layoutOnly ? null : import('./stage.js')]);
        world = layoutOnly ? { frame() {}, resize() {}, calm() {} } : makeWorld({ calm });
        stage = kit ? kit.makeStage(view, world, { touch: phone }) : { draw() {}, info: () => ({ calls: 0, triangles: 0, scale: 1 }), onLost() {}, end() {} };
        stage.onLost(() => { stage.end(); stage = world = null; pause('The 3D picture was lost. Restart to carry on.'); });
      }
    } catch (e) { console.error(e); $('loading').hidden = true; stage = world = null; set('none', 'none'); return; }
    $('loading').hidden = true; world.calm(calm); input.release();
    const aspect = view.clientWidth / Math.max(1, view.clientHeight);
    check = kind === 'check' ? makeCheck() : null; aim = { x: 0, y: 0 };
    game = cfg.rules.newGame(check ? 7 : Math.floor(Math.random() * 2 ** 31), { aspect, wave: check ? cfg.checkWave : 1 });
    $('t-check').hidden = !check; set(check ? 'check' : 'play', null);
    if (!check) { view.focus({ preventScroll: true }); cfg.opening(game, tell); }
    go();
  }
  function pause(note) {
    if (mode === 'check') { halt(); check = null; set('start', 'start'); say('Self-check stopped, because the page was hidden.'); return; }
    if (mode !== 'play') return; halt(); input.release(); sound.rest(); asked = false; label('restart', 'Restart');
    const lost = typeof note === 'string'; $('pause-note').textContent = lost ? note : ''; button('resume').hidden = lost; set('pause', 'pause'); if (lost) button('restart').focus();
  }
  const resume = () => { if (mode !== 'pause' || !stage) return; sound.wake(); set('play', null); view.focus({ preventScroll: true }); go(); };
  function over(e) {
    if (mode === 'check') { game = cfg.rules.newGame(11, { aspect: view.clientWidth / Math.max(1, view.clientHeight), wave: cfg.checkWave }); return; }
    if (mode !== 'play') return; set('over', null); input.release();
    const first = best(cfg.id) === 0, beaten = record(cfg.id, e.score);
    endTimer = setTimeout(() => {
      halt(); $('end-title').textContent = e.won ? 'All 10 waves cleared' : beaten && !first ? 'New best score' : 'Game over'; $('end-score').textContent = number(e.score); $('end-best').textContent = number(best(cfg.id));
      cfg.summary(e, (id, text) => { $(id).textContent = text; }); $('save').checked = saving(); set('end', 'end'); say(`${$('end-title').textContent}. Score ${number(e.score)}.`);
    }, 1100);
  }
  function finishCheck() {
    halt(); const i = stage.info(), r = check.result([`Screen ${innerWidth} × ${innerHeight}, picture at ${i.scale}x`, `${i.calls} draws and ${number(i.triangles)} triangles in the last frame`], phone); check = null;
    const table = $('check-rows'); table.replaceChildren(...r.rows.map(([name, value, ok, want]) => { const tr = document.createElement('tr'); for (const [tag, text] of [['th', name], ['td', value], ['td', ok === null ? '' : ok ? 'OK' : `Not met (${want})`]]) { const c = document.createElement(tag); c.textContent = text; if (tag === 'th') c.scope = 'row'; tr.append(c); } return tr; }));
    $('check-title').textContent = r.pass ? 'Self-check passed' : 'Self-check: not all met'; $('check-notes').textContent = r.notes.join('. ') + '.'; set('checked', 'check');
  }

  // ---------- buttons and keys ----------
  const button = (name) => document.querySelector(`[data-do="${name}"]`), label = (name, text) => { button(name).textContent = text; };
  const muted = (m) => { sound.setMuted(m); for (const b of document.querySelectorAll('[data-do="mute"]')) { b.setAttribute('aria-pressed', m); b.setAttribute('aria-label', m ? 'Sound is off' : 'Sound is on'); } $('mute-word').textContent = m ? 'Sound: off' : 'Sound: on'; };
  const soften = (c) => { calm = c; world?.calm(c); root.classList.toggle('gm-calm', c); const b = button('calm'); b.setAttribute('aria-pressed', c); b.textContent = c ? 'Less motion: on' : 'Less motion: off'; };
  const does = {
    play: () => open('play'), again: () => open('play'), check: () => { listen(); open('check'); }, pause: () => pause(), resume, mute: () => {const m=!sound.isMuted(); muted(m); globalThis.OSGArcadePrefs?.writeMute(m)}, calm: () => soften(!calm),
    restart: () => { if (!asked && !button('resume').hidden) { asked = true; label('restart', 'Restart and lose this score?'); return; } if (!stage) { mode = 'start'; } open('play'); },
    back: () => { set('start', 'start'); },
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) does[b.dataset.do]?.(); });
  $('save').addEventListener('change', (e) => setSaving(e.target.checked));
  addEventListener('keydown', (e) => {
    if (mode === 'play' && (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'))) { e.preventDefault(); e.stopImmediatePropagation(); return; } // the site search stays shut during play
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !['play', 'pause'].includes(mode)) return;
    const k = e.key.toLowerCase();
    if (k === 'p' || k === 'escape') { e.preventDefault(); mode === 'play' ? pause() : resume(); } else if (k === 'm') does.mute();
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('blur', () => { if (mode === 'play') pause(); }); addEventListener('pagehide', () => pause());
  new ResizeObserver(() => { if (game && view.clientHeight) cfg.rules.setView(game, view.clientWidth / view.clientHeight); }).observe(view);
  wish.addEventListener('change', (e) => soften(e.matches));

  // ---------- opening ----------
  soften(calm); muted(globalThis.OSGArcadePrefs?.readMute() ?? true); $('start-best').textContent = best(cfg.id) ? `Your best score: ${number(best(cfg.id))}` : '';
  if (location.hash === '#check' || location.hostname.endsWith('.vercel.app')) { listen(); button('check').hidden = false; }
  if (layoutOnly) { set('start', 'start'); return; }
  import('./support.js').then(({ canDraw }) => { if (canDraw()) set('start', 'start'); else set('none', 'none'); });
}
