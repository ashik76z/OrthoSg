// Comet Reef: score bar, words and sounds.
import { run, number } from '../kit/run.js';
import { controls } from './controls.js';
import * as rules from './rules.js';

const NAMES = { wheel: 'The wheel', ribbon: 'The ribbon', fan: 'The fan', spiral: 'Twin spiral', gate: 'The gate' }, POWER = { rapid: 'Rapid fire', spread: 'Spread shot' }, $ = (id) => document.getElementById(id);
run({
  id: 'comet-reef', rules, controls, load: () => import('./scene.js'), checkWave: 7,
  opening(s, { toast, say }) { toast('Wave 1: the wheel', 'Keep the drifters off the rail'); say('Wave 1, the wheel. Keep the drifters off the rail.'); },
  hud(s, { put }) {
    put('h-score', number(s.score)); put('h-by', ''); put('h-wave', `Wave ${s.wave}`); put('h-lives', `Lives ${s.lives}`); put('h-shield', s.shield ? 'Shield up' : 'No shield');
    const p = $('power'); p.hidden = !s.power; if (s.power) { put('h-power', `${POWER[s.power]} ${Math.ceil(s.powerLeft)} s`); }
    $('h-bar').style.transform = `scaleX(${s.count ? s.foes.length / s.count : 0})`; $('hud').classList.toggle('late', s.lives === 1);
  },
  hear(e, { toast, say, pop, sound: { tone, burst } }, s) {
    const at = (text) => pop(e.x / (s.H * 1.45), 0.42 + (e.z + 9) * -0.018, text);
    if (e.t === 'shot') tone({ from: 1250, to: 420, length: 0.09, gain: 0.1, type: 'square' });
    if (e.t === 'bolt') tone({ from: 300, to: 190, length: 0.12, gain: 0.06, type: 'sawtooth' });
    if (e.t === 'chip') tone({ from: 620, to: 540, length: 0.06, gain: 0.12 });
    if (e.t === 'down') { burst({ from: 2400, to: 200, length: 0.22, gain: 0.3 }); tone({ from: { ray: 520, thorn: 410, bell: 300 }[e.kind], to: 110, length: 0.2, gain: 0.14, type: 'square' }); }
    if (e.t === 'ice') burst({ from: 5200, to: 2600, length: 0.07, gain: 0.16 });
    if (e.t === 'dive') tone({ from: 900, to: 260, length: 0.7, gain: 0.09, type: 'sine' });
    if (e.t === 'comet') { tone({ from: 1568, length: 0.1, gain: 0.09, type: 'sine' }); tone({ from: 1174, length: 0.12, gain: 0.09, type: 'sine', wait: 0.1 }); tone({ from: 1760, length: 0.2, gain: 0.09, type: 'sine', wait: 0.21 }); }
    if (e.t === 'mail') { burst({ from: 4000, to: 500, length: 0.3, gain: 0.25 }); [0, 0.07, 0.14].forEach((wait, i) => tone({ from: [988, 1318, 1760][i], length: 0.2, gain: 0.13, wait })); at(`+${e.points}`); }
    if (e.t === 'power') { tone({ from: 440, to: 1320, length: 0.28, gain: 0.16 }); toast(POWER[e.kind], 'for 8 seconds', 1100); say(`${POWER[e.kind]} for 8 seconds.`); }
    if (e.t === 'spent') tone({ from: 660, to: 330, length: 0.15, gain: 0.1 });
    if (e.t === 'shield') { tone({ from: 700, to: 180, length: 0.35, gain: 0.2 }); burst({ from: 1500, to: 200, length: 0.3, gain: 0.25 }); say('Shield down.'); }
    if (e.t === 'hit') { burst({ from: 1200, to: 60, length: 0.6, gain: 0.6 }); tone({ from: 220, to: 50, length: 0.5, gain: 0.25, type: 'sawtooth' }); if (e.lives) { toast(e.lives === 1 ? 'Last life' : `${e.lives} lives left`, '', 1100); say(`Hit. ${e.lives} ${e.lives === 1 ? 'life' : 'lives'} left.`); } }
    if (e.t === 'clear') { [0, 0.09, 0.18, 0.3].forEach((wait, i) => tone({ from: [440, 659, 587, 988][i], length: 0.26, gain: 0.13, wait })); toast(`Wave ${e.wave} cleared`, `Bonus ${number(e.bonus)}. Ice regrows and the shield is back`, 2200); say(`Wave ${e.wave} cleared. Score ${number(s.score)}.`); }
    if (e.t === 'wave') { toast(`Wave ${e.wave}: ${NAMES[e.sector].toLowerCase()}`, '', 1500); say(`Wave ${e.wave}, ${NAMES[e.sector].toLowerCase()}.`); }
    if (e.t === 'over') { tone({ from: 330, to: 82, length: 0.9, gain: 0.2 }); toast(e.why === 'landed' ? 'They reached the rail' : 'Out of lives', '', 1200); }
  },
  summary(e, put) { put('end-wave', String(e.wave)); put('end-downed', String(e.downed)); put('end-accuracy', `${e.accuracy}%`); },
});
