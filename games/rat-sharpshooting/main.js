// Rat Sharpshooting: score bar, words and sounds.
import { run, number } from '../kit/run.js';
import { controls } from './controls.js';
import * as rules from './rules.js';

const sight = document.getElementById('sight');
run({
  id: 'rat-sharpshooting', rules, controls, load: () => import('./scene.js'), checkWave: 9,
  opening(s, { toast, say }) { toast('Wave 1', `Hit ${s.need} rats in 30 seconds`); say(`Wave 1. Hit ${s.need} rats in 30 seconds.`); },
  hud(s, { put }, aim) {
    const by = rules.multiplier(s.run);
    put('h-score', number(s.score)); put('h-by', by > 1 ? `x${by}` : ''); put('h-wave', `Wave ${s.wave}/${rules.LAST_WAVE}`); put('h-hits', `${Math.min(s.waveHits, s.need)} of ${s.need}`); put('h-time', `${Math.ceil(s.time)} s`);
    document.getElementById('h-bar').style.transform = `scaleX(${s.time / rules.WAVE_TIME})`; document.getElementById('hud').classList.toggle('late', s.time < 6 && s.phase === 'play');
    sight.style.left = `${50 + 50 * aim.x}%`; sight.style.top = `${50 - 50 * aim.y}%`; sight.classList.toggle('wait', s.cool > 0);
  },
  hear(e, { toast, say, pop, sound: { tone, burst } }, s) {
    if (e.t === 'shot') { burst({ from: 1800, to: 300, length: 0.07, gain: 0.35 }); tone({ from: 320, to: 120, length: 0.07, gain: 0.25 }); }
    if (e.t === 'hit') {
      const up = [1, 1.19, 1.41, 1.68][e.by - 1]; tone({ from: 880 * up, to: 990 * up, length: 0.22, gain: 0.22 }); tone({ from: 1760 * up, length: 0.12, gain: 0.1, type: 'sine' }); tone({ from: 240, to: 720, length: 0.25, gain: 0.09, type: 'square', wait: 0.05 });
      if (e.rat.kind === 'bonus') tone({ from: 1320, to: 1980, length: 0.35, gain: 0.18, wait: 0.12 });
      const d = -rules.SHELVES[e.rat.shelf].z; pop(e.at.x / (s.lens.h * d), (e.at.y + 0.35 - rules.EYE) / (s.lens.v * d), `+${e.points}`);
    }
    if (e.t === 'miss') burst(e.at.kind === 'cover' ? { from: 500, to: 120, length: 0.12, gain: 0.5 } : { from: 260, to: 80, length: 0.1, gain: 0.3 });
    if (e.t === 'bonus') { tone({ from: 1046, length: 0.1, gain: 0.12, type: 'sine' }); tone({ from: 1396, length: 0.18, gain: 0.12, type: 'sine', wait: 0.11 }); }
    if (e.t === 'clear') {
      [0, 0.1, 0.2].forEach((wait, i) => tone({ from: [523, 698, 932][i], length: 0.3, gain: 0.16, wait }));
      toast(`Wave ${e.wave} cleared`, `${e.accuracy}% accuracy, best run ${e.run}. Bonus ${number(e.bonus)}`, 2400); say(`Wave ${e.wave} cleared. ${e.accuracy} percent accuracy. Bonus ${number(e.bonus)}. Score ${number(s.score)}.`);
    }
    if (e.t === 'wave') { toast(`Wave ${e.wave}/${rules.LAST_WAVE}${e.theme ? ' · ' + e.theme : ''}`, `Hit ${e.need} rats in 30 seconds`); say(`Wave ${e.wave} of ${rules.LAST_WAVE}. ${e.theme || ''} Hit ${e.need} rats.`); }
    if (e.t === 'over') { tone({ from: 392, to: 196, length: 0.5, gain: 0.2 }); toast('Time is up', '', 1200); }
  },
  summary(e, put) { put('end-wave', String(e.wave)); put('end-accuracy', `${e.accuracy}%`); put('end-run', String(e.run)); },
});
