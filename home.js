'use strict';
(() => {
  // ---- content for the daily rotation (all pre-verified; update monthly with the digest) ----
  const PAPERS = [
    { id: '43159339', lv: 'II', c: 'lv1', t: 'Medial vs anterior open reduction for DDH, followed to skeletal maturity', b: 'In this cohort, spica abduction of 60 degrees or more after medial open reduction was strongly associated with growth disturbance.' },
    { id: '43024746', lv: 'III', c: 'lv2', t: 'Emergency department closed reduction for Gartland III supracondylar fractures', b: 'No vascular injuries followed ED reduction; new nerve deficits appeared only in children left unreduced while waiting for theatre.' },
    { id: '43037963', lv: 'III', c: 'lv2', t: '3D ultrasound and residual dysplasia after Pavlik treatment', b: 'One in six hips judged normal on 2D ultrasound at wean still had radiographic dysplasia at 6 months.' },
    { id: '43012677', lv: 'III', c: 'lv2', t: 'How long to follow infants at risk of DDH after a normal ultrasound', b: 'None of 4233 at-risk infants with a normal screening ultrasound went on to need DDH treatment.' },
    { id: '43059626', lv: 'IV', c: 'lv3', t: 'How reliable is ultrasound for patellofemoral instability?', b: 'Osseous trochlear shape and patellar height were measured reliably; the authors call for paediatric validation.' }
  ];
  const GAMES = [
    { s: 'ortho-connections', n: 'Ortho Connections', d: 'Daily 4×4 grid. Find four clinical groups of four.' },
    { s: 'cast-patrol', n: 'Cast Patrol', d: 'Triage plastered limbs before they leave the belt. Miss a compartment syndrome and it’s over.' },
    { s: 'c-arm-sniper', n: 'C-Arm Sniper', d: 'Pin supracondylar fractures with lateral K-wires. Every fluoro shot costs.' },
    { s: 'night-float', n: 'Night Float', d: 'Survive two minutes of on-call bleeps. Prioritise or perish.' },
    { s: 'fracture-or-physis', n: 'Fracture or Physis?', d: 'Sixty seconds of elbow and wrist schematics. Normal growth or injury?' },
    { s: 'gait-detective', n: 'Gait Detective', d: 'Name the gait from side and front views, then pick the culprit.' }
  ];
  const modes = [...document.querySelectorAll('.mode')];

  // ---- today's date and picks, by Singapore calendar day (UTC+8, no DST) ----
  const sgt = new Date(Date.now() + 8 * 3600e3);
  const day = Math.floor(sgt.getTime() / 864e5);
  const iso = sgt.toISOString().slice(0, 10);
  const D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const t = document.getElementById('today');
  if (t) { t.dateTime = iso; t.textContent = `${D[sgt.getUTCDay()]} ${sgt.getUTCDate()} ${M[sgt.getUTCMonth()]} ${sgt.getUTCFullYear()}`; }

  const set = (root, f, text) => { const el = root.querySelector(`[data-f="${f}"]`); if (el) el.textContent = text; };
  const p = PAPERS[day % PAPERS.length], pp = document.getElementById('pick-paper');
  if (pp) {
    const a = pp.querySelector('h3 a'); a.href = `/literature#p-${p.id}`;
    const lv = a.querySelector('.lv'); lv.textContent = p.lv; lv.className = `lv ${p.c}`;
    set(pp, 'title', p.t); set(pp, 'body', p.b);
  }
  const g = GAMES[(day * 5 + 2) % GAMES.length], pg = document.getElementById('pick-game');
  if (pg) { const a = pg.querySelector('h3 a'); a.href = `/games/${g.s}.html`; a.textContent = g.n; set(pg, 'body', g.d); }
  const m = modes[(day * 7 + 3) % modes.length], pr = document.getElementById('pick-prompt');
  const promptText = (el) => el.querySelector('.prompt').textContent.trim();
  if (pr && m) { set(pr, 'title', m.querySelector('h3').textContent); set(pr, 'body', promptText(m)); }

  // ---- copy ----
  const status = document.getElementById('copy-status');
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok; }
  }
  function flash(btn, ok, label) { btn.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => { btn.textContent = label; }, 1800); }

  document.getElementById('pick-copy')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; const ok = await copy(promptText(m)); flash(btn, ok, 'Copy prompt');
  });

  // ---- finals trainer tabs (WAI-ARIA tabs pattern) ----
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function select(tab, focus) {
    tabs.forEach((x) => { const on = x === tab; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
    if (focus) tab.focus();
    if (status) status.textContent = '';
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (e) => {
      const vertical = matchMedia('(min-width: 701px)').matches;
      const next = vertical ? 'ArrowDown' : 'ArrowRight', prev = vertical ? 'ArrowUp' : 'ArrowLeft';
      let j = null;
      if (e.key === next) j = (i + 1) % tabs.length; else if (e.key === prev) j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
      if (j !== null) { e.preventDefault(); select(tabs[j], true); }
    });
  });
  // deep link: /#finals-viva opens that format
  const hash = location.hash.match(/^#finals-(\w+)$/);
  if (hash) { const tab = document.getElementById(`t-${hash[1]}`); if (tab) { select(tab, false); document.getElementById('finals').scrollIntoView(); } }

  document.getElementById('copy-mode')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget, cur = modes.find((x) => !x.hidden); const ok = await copy(promptText(cur));
    flash(btn, ok, 'Copy prompt');
    if (status) status.textContent = ok ? `“${cur.querySelector('h3').textContent}” prompt copied. Paste it into your AI assistant.` : 'Copy failed. Select the prompt text and copy it manually.';
  });
})();
