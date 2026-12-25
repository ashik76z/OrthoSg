// OrthoSG Research Studio v3.0 — interface. Static, client-side, no storage of user text, no network calls.
import { PROMPTS, CATEGORIES, STAGES, LEGACY } from './data/prompts.js';
import { PATHWAYS, GROUPS, KINDS, EXCLUDED_ADVANCED } from './data/pathways.js';
import { GUIDELINES, TYPES as GTYPES, DISTINCTIONS, CHECKED_ON } from './data/guidelines.js';
import { EXAMPLES } from './data/examples.js';
import { compose, anatomy, missingEssentials, PLATFORMS, LEVELS, MODES } from './engine/compose.js';
import { check, scan, GUARD_READY } from './engine/guard.js';
import * as T from './engine/tools.js';

/* ---------- utilities ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const P = Object.fromEntries(PROMPTS.map((p) => [p.id, p]));
const PW = Object.fromEntries(PATHWAYS.map((p) => [p.id, p]));
const G = Object.fromEntries(GUIDELINES.map((g) => [g.id, g]));
const CH = ['start', 'design', 'plan', 'evidence', 'analyse', 'write', 'submit', 'integrity'];
const CHN = ['Start a project', 'Choose a study design', 'Plan my research', 'Find and verify evidence', 'Design and analyse', 'Write and revise', 'Submit and present', 'Research integrity'];
let uid = 0; const nid = (p = 'f') => `${p}${++uid}`;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); }

async function rawCopy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;top:0';
    document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) { ok = false; } a.remove(); return ok;
  }
}

/* ---------- guard dialog (fail closed) ---------- */
let lastFocus = null;
function dialog(title, bodyHTML, actions) {
  const d = $('#guardDialog'); lastFocus = document.activeElement;
  $('#gdH').textContent = title; $('#gdBody').innerHTML = bodyHTML;
  const box = $('#gdActions'); box.innerHTML = '';
  actions.forEach(([label, fn, primary]) => { const b = document.createElement('button'); b.type = 'button'; b.className = primary ? 'btn' : 'btn ghost'; b.textContent = label; b.onclick = () => { closeDialog(); fn && fn(); }; box.appendChild(b); });
  d.hidden = false; document.body.classList.add('modal-open'); box.querySelector('button')?.focus();
}
function closeDialog() { $('#guardDialog').hidden = true; document.body.classList.remove('modal-open'); lastFocus?.focus?.(); }
document.addEventListener('keydown', (e) => {
  const d = $('#guardDialog'); if (d.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); closeDialog(); }
  if (e.key === 'Tab') { const f = $$('button', d); const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
});

// Every copy or export of user-completed text goes through here.
async function guardedCopy(text, fields, okMsg, onBlockedFocus) {
  if (!GUARD_READY || typeof check !== 'function') { dialog('Not copied', '<p>The identifier check did not load, so copying is switched off. Reload the page.</p>', [['Close']]); return false; }
  const r = check(fields || {});
  if (!r.ok) {
    const items = r.hits.map((h) => `<li><strong>${esc(h.field)}</strong>: ${esc(h.label)}${h.count > 1 ? ` (${h.count})` : ''}</li>`).join('');
    dialog('Not copied: possible identifiers', `<p>The check found text that looks like patient or personal identifiers. Nothing was copied. The matched text is not shown here.</p><ul>${items}</ul><p class="fine">Replace identifiers with age band, sex, laterality and relative time (Day 0, Week 6). Automated checks cannot guarantee anonymisation: you remain responsible.</p>`, [['Go back and edit', onBlockedFocus, true]]);
    return false;
  }
  const ok = await rawCopy(text); toast(ok ? okMsg : 'Copy failed: select the text and copy it manually.'); return ok;
}
function guardedDownload(name, text, fields, mime = 'text/csv') {
  const r = check(fields || {});
  if (!r.ok) { dialog('Not exported: possible identifiers', `<p>The file was not created.</p><ul>${r.hits.map((h) => `<li><strong>${esc(h.field)}</strong>: ${esc(h.label)}</li>`).join('')}</ul>`, [['Go back and edit', null, true]]); return; }
  const u = URL.createObjectURL(new Blob([text], { type: mime })); const a = Object.assign(document.createElement('a'), { href: u, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 800);
}

/* ---------- state (memory only) ---------- */
const S = { experience: '', path: '', stage: '', months: '6', hours: '6', resources: [], platform: 'universal', level: '', mode: '', deliverable: '' };
const ST = { id: 'A1', platform: 'universal', level: 'guided', mode: null, values: {}, q: '', stage: '', cat: '', path: '', mine: false };
const defaultLevel = () => S.level || ({ first: 'guided', some: 'quick', experienced: 'rigorous' }[S.experience] || 'guided');

/* ---------- shared helpers ---------- */
const sel = (id, label, opts, val, extra = '') => `<label class="fld"><span>${label}</span><select id="${id}" ${extra}>${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const pathOpts = (blank = 'Not sure yet') => [['', blank], ...GROUPS.flatMap((g) => PATHWAYS.filter((p) => p.group === g).map((p) => [p.id, `${p.n}. ${p.name}`]))];
function recommended(limit = 6) {
  const st = Number(S.stage) || 0; const lv = defaultLevel();
  return PROMPTS.map((p) => {
    let s = 0; if (st && p.stages.includes(st)) s += 3; if (S.path) s += p.paths === '*' ? 1 : p.paths.includes(S.path) ? 4 : -2;
    if (S.path && PW[S.path].prompts.includes(p.id)) s += 3; if (S.experience === 'first' && p.cat === 'A') s += 1;
    if (S.deliverable === 'abstract' && p.cat === 'T') s += 3; if (S.deliverable === 'audit' && ['H4'].includes(p.id)) s += 3;
    if (!S.resources.includes('statistician') && ['K1', 'L1', 'W3'].includes(p.id)) s += 1;
    return { p, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => ({ ...x.p, lv }));
}
/* ---------- 1. Question builder ---------- */
const QB = { type: 'effect', fields: {} };
function renderQB() {
  const body = $('#qbuilder .tool-body');
  body.innerHTML = `<div class="seg" role="radiogroup" aria-label="What do you want to establish?">${Object.entries(T.QTYPES).map(([k, t]) => `<label class="segopt"><input type="radio" name="qtype" value="${k}"${k === QB.type ? ' checked' : ''}><span>${esc(t.label)}</span></label>`).join('')}</div>
    <div class="qb-grid"><form id="qbForm" class="qb-fields" autocomplete="off"></form><div class="qb-out" aria-live="polite"><p class="kicker" id="qbFw"></p><p class="qb-q" id="qbQ"></p><ul class="flags" id="qbFlags"></ul><div id="qbPaths"></div>
    <div class="row"><button type="button" class="btn sm" id="qbCopy">Copy question</button><button type="button" class="btn sm ghost" id="qbEx">Load a fictional example</button><button type="button" class="btn sm ghost" id="qbReset">Clear</button><a class="btn sm ghost" href="#prompt/C2">Stress-test it (C2)</a></div></div></div>
    <p class="fine">Your text stays in this tab’s memory and is checked for identifiers before copying.</p>`;
  $$('input[name=qtype]', body).forEach((r) => r.onchange = () => { QB.type = r.value; QB.fields = {}; drawQBFields(); updateQB(); });
  $('#qbCopy').onclick = () => { const r = T.buildQuestion(QB.type, QB.fields); guardedCopy(r.text, Object.fromEntries(T.QTYPES[QB.type].fields.map(([k, l]) => [l, QB.fields[k] || ''])), 'Question copied', () => $('#qbForm input')?.focus()); };
  $('#qbReset').onclick = () => { QB.fields = {}; drawQBFields(); updateQB(); };
  $('#qbEx').onclick = () => { QB.fields = QEX[QB.type] ? { ...QEX[QB.type] } : {}; drawQBFields(); updateQB(); };
  drawQBFields(); updateQB();
}
const QEX = {
  effect: { P: 'children aged 4–12 with displaced extension-type supracondylar humerus fractures', I: 'lateral-entry pinning', C: 'crossed pinning', O: 'loss of reduction on radiographs (change in Baumann angle)', T: 'first follow-up' },
  association: { P: 'adolescents aged 12–17 with medial epicondyle fractures treated non-operatively', E: 'immobilisation in a long-arm cast', C: 'a sling', O: 'documented return to sport', T: '12 weeks' },
  frequency: { Co: 'recorded vitamin D insufficiency', Cx: 'a sports injury clinic over 12 months', Pop: 'adolescents aged 12–17' },
  accuracy: { P: 'children aged 4–14 with suspected distal forearm fracture', I: 'point-of-care ultrasound', R: 'radiographs', D: 'distal forearm fracture' },
  measurement: { M: 'Baumann angle', R: 'students, trainees and consultants', S: 'de-identified elbow radiographs of children', Pr: 'inter- and intra-rater reliability' },
  experience: { S: 'parents of infants under 6 months treated with a Pavlik harness', PI: 'the first weeks of harness treatment', D: 'semi-structured interviews', E: 'practical and emotional challenges', R: 'qualitative' },
  scope: { P: 'children and adolescents', C1: 'artificial intelligence for fracture detection on radiographs', C2: 'any clinical setting' },
  service: { S: 'the departmental documentation standard', Cr: 'distal neurovascular status documented before and after closed reduction', P: 'children with forearm fractures over three months' },
  ai: { T: 'answering common parent questions about clubfoot', M: 'two general-purpose chatbots (versions recorded on the day)', In: '40 fixed parent questions', R: 'a published clinical guideline', O: 'accuracy, completeness and potential for harm' }
};
function drawQBFields() {
  const f = $('#qbForm'); const t = T.QTYPES[QB.type];
  f.innerHTML = t.fields.map(([k, label]) => { const id = nid('qb'); return `<label class="fld" for="${id}"><span>${esc(label)}${(t.opt || []).includes(k) ? ' <i>(optional)</i>' : ''}</span><input id="${id}" data-k="${k}" type="text" value="${esc(QB.fields[k] || '')}" placeholder="${esc(QEX[QB.type]?.[k] ? `e.g. ${QEX[QB.type][k]}` : '')}"></label>`; }).join('');
  f.oninput = (e) => { const k = e.target.dataset.k; if (k) { QB.fields[k] = e.target.value; updateQB(); } };
}
function updateQB() {
  const r = T.buildQuestion(QB.type, QB.fields);
  $('#qbFw').textContent = `Framework: ${r.framework}`; $('#qbQ').textContent = r.text;
  $('#qbFlags').innerHTML = r.flags.length ? r.flags.map((x) => `<li class="${x.sev}"><b>${x.sev === 'major' ? 'Fix' : 'Consider'}</b> ${esc(x.msg)}</li>`).join('') : '<li class="ok"><b>Clear</b> No structural problems found. Now test it with FINER (Prompt C2) and a novelty search (Prompt D1).</li>';
  $('#qbPaths').innerHTML = `<p class="fine">Designs that usually fit: ${r.paths.map((p) => `<a href="#pathway/${p.id}">${esc(p.name)}</a>`).join(' · ')}</p>`;
}

/* ---------- 2. Navigator ---------- */
const NV = { a: {}, pinned: null };
function renderNav() {
  const body = $('#navigator .tool-body');
  const q = (key, label, opts) => `<fieldset class="nv-q"><legend>${esc(label)}</legend><div class="seg sm">${opts.map(([v, t]) => `<label class="segopt"><input type="radio" name="nv-${key}" value="${v}"${NV.a[key] === v ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></fieldset>`;
  const main = ['data', 'months'], more = Object.keys(T.NAV_Q).filter((k) => !main.includes(k));
  body.innerHTML = `<div class="nv-grid"><form id="nvForm">${q('aim', '1. What do you want to find out?', T.AIMS.map(([k, l]) => [k, l]))}${main.map((k, i) => q(k, `${i + 2}. ${T.NAV_Q[k][0]}`, T.NAV_Q[k][1])).join('')}
  <details class="more-q"><summary>More questions (optional)</summary>${more.map((k) => q(k, T.NAV_Q[k][0], T.NAV_Q[k][1])).join('')}</details>
  <div class="row"><button type="button" class="btn sm ghost" id="nvReset">Start again</button></div></form>
  <div class="nv-out" id="nvOut" aria-live="polite"></div></div>`;
  $('#nvForm').onchange = (e) => { const n = e.target.name?.replace('nv-', ''); if (n) { NV.a[n] = e.target.value; drawNav(); } };
  $('#nvReset').onclick = () => { NV.a = {}; NV.pinned = null; renderNav(); };
  drawNav();
}
function navCard(r, label) {
  const x = r.ranked;
  const card = (c, i) => `<article class="nv-card${i === 0 ? ' top' : ''}${c.blocked ? ' blocked' : ''}"><p class="kicker">${i === 0 ? 'Most suitable' : `Alternative ${i}`} · ${esc(KINDS[c.kind])}</p><h4><a href="#pathway/${c.id}">${esc(c.name)}</a></h4>
    <p><b>Why it fits:</b> ${esc(c.why)}</p><p><b>Avoid when:</b> ${esc(c.avoid)}</p>${c.issues.length ? `<ul class="flags">${c.issues.map((t) => `<li class="major"><b>Limitation</b> ${esc(t)}</li>`).join('')}</ul>` : ''}${i === 0 ? `<p><b>Next step:</b> ${esc(c.next)}</p>` : ''}</article>`;
  return `<div class="nv-res">${label ? `<p class="kicker">${esc(label)}</p>` : ''}<p class="nv-aim">${esc(r.aim)}</p>${x.slice(0, 3).map(card).join('')}${r.still.length ? `<p class="fine"><b>Still unknown:</b> ${r.still.map(esc).join(' · ')}</p>` : ''}<p class="fine">${esc(r.note)}</p></div>`;
}
function drawNav() {
  const out = $('#nvOut'); if (!NV.a.aim) { out.innerHTML = '<p class="empty">Start with the first question. The recommendation appears here and explains its reasoning.</p>'; return; }
  const r = T.navigate(NV.a);
  out.innerHTML = `${navCard(r)}<div class="row"><button type="button" class="btn sm ghost" id="nvPin">${NV.pinned ? 'Replace pinned result' : 'Pin this result to compare'}</button>${NV.pinned ? '<button type="button" class="btn sm ghost" id="nvUnpin">Remove pin</button>' : ''}</div>${NV.pinned ? `<div class="pinned">${navCard(NV.pinned.r, 'Pinned for comparison')}</div>` : ''}`;
  $('#nvPin').onclick = () => { NV.pinned = { r }; drawNav(); toast('Result pinned. Change answers to compare.'); };
  if ($('#nvUnpin')) $('#nvUnpin').onclick = () => { NV.pinned = null; drawNav(); };
}

/* ---------- 3. Planner ---------- */
function nextMonday() { const d = new Date(); const day = d.getDay(); d.setDate(d.getDate() + ((8 - day) % 7 || 7)); return d.toISOString().slice(0, 10); }
const PHASE_PROMPTS = { q: ['C1', 'D1'], p: ['H1', 'K1'], w: ['I1', 'I2'], d: ['J1', 'G2'], a: ['L1', 'M1'], x: ['P1', 'W4'] };
function renderPlanner() {
  const body = $('#planner .tool-body');
  body.innerHTML = `<form class="pl-form" id="plForm" autocomplete="off">
    ${sel('pl-path', 'Pathway', pathOpts('Choose a pathway').slice(1), S.path || 'retro')}
    <label class="fld"><span>Duration (months)</span><input id="pl-months" type="range" min="3" max="12" step="1" value="${esc(S.months)}"><output id="pl-mo"></output></label>
    <label class="fld"><span>Hours per week</span><input id="pl-hours" type="number" min="1" max="40" value="${esc(S.hours)}"></label>
    <label class="fld"><span>Start date</span><input id="pl-start" type="date" value="${nextMonday()}"></label>
    <label class="fld"><span>Approval wait in weeks (your estimate: ask your supervisor)</span><input id="pl-wait" type="number" min="0" max="52" value="0"></label>
    ${sel('pl-exp', 'Experience', Object.entries(T.EXPERIENCE).map(([k, v]) => [k, v.label]), S.experience || 'some')}
    <label class="fld"><span>Adjust effort assumptions</span><input id="pl-scale" type="range" min="0.6" max="1.6" step="0.1" value="1"><output id="pl-sc"></output></label>
  </form><div id="plOut" aria-live="polite"></div>`;
  $('#plForm').oninput = (e) => { if (e.target.id) e.target.dataset.touched = '1'; updatePlan(); };
  updatePlan();
}
function updatePlan() {
  const v = (id) => $(`#${id}`).value; $('#pl-mo').textContent = `${v('pl-months')} months`; $('#pl-sc').textContent = `× ${Number(v('pl-scale')).toFixed(1)}`;
  const sd = v('pl-start') ? new Date(`${v('pl-start')}T00:00:00Z`) : undefined;
  const r = T.plan({ path: v('pl-path'), months: Number(v('pl-months')), hours: Number(v('pl-hours')), start: sd, wait: Number(v('pl-wait')), experience: v('pl-exp'), scale: Number(v('pl-scale')) });
  if (!r) return;
  const tot = Math.max(r.totalWeeks, r.availableWeeks);
  const pct = (w) => `${(w / tot) * 100}%`;
  const label = { fits: 'Fits, with slack', tight: 'Tight: little room for delay', exceeds: 'Does not fit as planned' }[r.verdict];
  $('#plOut').innerHTML = `<p class="verdict ${r.verdict}"><b>${label}.</b> About ${r.totalWeeks} weeks of work against ${r.availableWeeks} available.</p>
   <div class="gantt" role="table" aria-label="Project timeline">
   ${r.phases.map((p) => `<div class="g-row" role="row"><span class="g-lab" role="rowheader">${esc(p.label)}${p.hours != null ? ` <i>${p.hours} h</i>` : ''}</span><span class="g-track" role="cell">${p.weeks > 0 ? `<span class="g-bar ${p.k}" style="left:${pct(p.startW)};width:${pct(p.weeks)}" title="${esc(`${p.start} to ${p.end}`)}"></span>` : '<span class="g-none">not entered</span>'}<span class="vh">${esc(`${p.start} to ${p.end}`)}</span></span><span class="g-dates" role="cell">${p.weeks > 0 ? `${esc(p.start)} – ${esc(p.end)}` : '—'}</span><span class="g-pr" role="cell">${PHASE_PROMPTS[p.k].map((id) => `<a href="#prompt/${id}">${id}</a>`).join(' ')}</span></div>`).join('')}
   <div class="g-row g-axis" aria-hidden="true"><span></span><span class="g-track"><span class="g-end" style="left:${pct(r.availableWeeks)}">end of your time</span></span><span></span><span></span></div></div>
   <h4 class="sub">Supervisor gates</h4><ol class="gates">${r.gates.map((g) => `<li><b>${esc(g.g)}</b> ${esc(g.title)} <span>${esc(g.date)}</span></li>`).join('')}</ol>
   ${r.advice.length ? `<h4 class="sub">If it does not fit</h4><ul class="flags">${r.advice.map((a) => `<li class="minor"><b>Option</b> ${esc(a)}</li>`).join('')}</ul>` : ''}
   <details class="assume"><summary>Planning assumptions</summary><ul>${r.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul><p class="fine">These are illustrative, not standards or institutional timelines. They never replace your supervisor’s judgement.</p></details>
   <div class="row"><button type="button" class="btn sm" id="plCopy">Copy plan</button></div>`;
  $('#plCopy').onclick = () => { const txt = [`RESEARCH PLAN: ${r.path}`, `${label}. ${r.totalWeeks} weeks of work; ${r.availableWeeks} available.`, '', ...r.phases.filter((p) => p.weeks > 0).map((p) => `- ${p.label}: ${p.start} to ${p.end}`), '', ...r.gates.map((g) => `${g.g} (${g.date}): ${g.title}`), '', 'Assumptions:', ...r.assumptions.map((a) => `- ${a}`)].join('\n'); guardedCopy(txt, {}, 'Plan copied'); };
}

/* ---------- Meeting builder ---------- */
function renderMeeting() {
  const body = $('#meeting .tool-body'); const M = T.MEETING;
  const cks = (name, list) => list.map((x) => `<label class="chk"><input type="checkbox" name="${name}" value="${esc(x)}"> ${esc(x)}</label>`).join('');
  body.innerHTML = `<div class="mt-grid"><form id="mtForm" autocomplete="off">${sel('mt-stage', 'Stage', M.stages.map((s) => [s, s]), M.stages[0])}${sel('mt-min', 'Length', [['15', '15 minutes'], ['30', '30 minutes'], ['45', '45 minutes']], '30')}
   <fieldset class="fld"><legend>Decisions needed</legend>${cks('dec', M.decisions)}</fieldset><fieldset class="fld"><legend>Blockers</legend>${cks('blk', M.blockers)}</fieldset>
   <label class="fld"><span>Done since last meeting (optional, one per line, no patient details)</span><textarea id="mt-done" rows="3"></textarea></label>
   <label class="fld"><span>Anything else (optional)</span><input id="mt-note" type="text"></label></form>
   <div><pre class="out" id="mtOut" aria-live="polite"></pre><div class="row"><button type="button" class="btn sm" id="mtCopy">Copy agenda</button><a class="btn sm ghost" href="#prompt/V2">Prompt V2</a></div></div></div>`;
  const upd = () => { const a = { stage: $('#mt-stage').value, minutes: $('#mt-min').value, decisions: $$('input[name=dec]:checked', body).map((x) => x.value), blockers: $$('input[name=blk]:checked', body).map((x) => x.value), done: $('#mt-done').value.split('\n').map((s) => s.trim()).filter(Boolean), note: $('#mt-note').value.trim() }; $('#mtOut').textContent = T.meetingAgenda(a); return a; };
  $('#mtForm').oninput = $('#mtForm').onchange = upd; upd();
  $('#mtCopy').onclick = () => { const a = upd(); guardedCopy($('#mtOut').textContent, { 'Done since last meeting': a.done.join('\n'), 'Anything else': a.note }, 'Agenda copied', () => $('#mt-done').focus()); };
}

/* ---------- 5. Evidence matrix ---------- */
function renderMatrix() {
  const body = $('#matrix .tool-body'); const names = { intervention: 'Review of interventions', prognosis: 'Prognostic factors', diagnostic: 'Diagnostic accuracy', qualitative: 'Qualitative evidence', ai: 'AI or LLM evaluations', scoping: 'Scoping review charting' };
  body.innerHTML = `${sel('mx-type', 'Review type', Object.entries(names), 'intervention')}<div id="mxOut"></div><div class="row"><button type="button" class="btn sm" id="mxCsv">Download blank CSV</button><button type="button" class="btn sm ghost" id="mxCopy">Copy header row</button><a class="btn sm ghost" href="#prompt/G2">Extract with Prompt G2</a></div>
  <p class="fine">DOIs and PMIDs go in only after you have retrieved and checked the record. A DOI that resolves does not prove the paper supports your claim.</p>`;
  const draw = () => { const c = T.MATRICES[$('#mx-type').value]; $('#mxOut').innerHTML = `<div class="mx-scroll" tabindex="0" role="region" aria-label="Evidence matrix columns"><table class="mx"><thead><tr>${c.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody><tr>${c.map(() => '<td></td>').join('')}</tr></tbody></table></div>`; };
  $('#mx-type').onchange = draw; draw();
  $('#mxCsv').onclick = () => guardedDownload(`evidence-matrix-${$('#mx-type').value}.csv`, T.toCSV(T.MATRICES[$('#mx-type').value]), {});
  $('#mxCopy').onclick = () => guardedCopy(T.MATRICES[$('#mx-type').value].join('\t'), {}, 'Header row copied');
}

/* ---------- 6. Stats ---------- */
const SA = {};
function renderStats() {
  const body = $('#stats .tool-body');
  body.innerHTML = `<div class="nv-grid"><form id="saForm">${Object.entries(T.STAT_Q).map(([k, [l, o]]) => `<fieldset class="nv-q"><legend>${esc(l)}</legend><div class="seg sm">${o.map(([v, t]) => `<label class="segopt"><input type="radio" name="sa-${k}" value="${v}"><span>${esc(t)}</span></label>`).join('')}</div></fieldset>`).join('')}</form><div id="saOut" aria-live="polite"></div></div>`;
  $('#saForm').onchange = (e) => { SA[e.target.name.replace('sa-', '')] = e.target.value; drawStats(); }; drawStats();
}
function drawStats() {
  const out = $('#saOut'); const r = T.statPlan(SA);
  if (!r) { out.innerHTML = '<p class="empty">Choose what the analysis is for and the outcome type.</p>'; return; }
  const list = (h, a, cls = '') => a.length ? `<h4 class="sub">${h}</h4><ul class="${cls}">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  out.innerHTML = `${list('Candidate approaches', r.options)}${list('Your analysis must also', r.req)}${list('Before you choose', r.assumptions)}${list('Report', r.report)}${list('Assumptions you will need for sample size', r.sampleInputs)}
   ${r.flags.length ? `<ul class="flags">${r.flags.map((f) => `<li class="major"><b>Statistician</b> ${esc(f)}</li>`).join('')}</ul>` : ''}
   <p class="fine">This assistant lists requirements; it does not choose your test or run anything. Next: ${r.prompts.map((id) => `<a href="#prompt/${id}">${id} ${esc(P[id].title)}</a>`).join(' · ')}</p>`;
}

/* ---------- 7. Reviewer 2 ---------- */
const RV = { path: 'retro', ticked: new Set() };
function renderReviewer() {
  const body = $('#reviewer .tool-body');
  body.innerHTML = `<div class="nv-grid"><div>${sel('rv-path', 'Pathway', pathOpts('Choose').slice(1), S.path || RV.path)}<fieldset class="fld" id="rvFeat"><legend>My proposal already…</legend></fieldset></div><div id="rvOut" aria-live="polite"></div></div>`;
  $('#rv-path').onchange = () => { RV.path = $('#rv-path').value; RV.ticked.clear(); drawRvFeatures(); };
  RV.path = $('#rv-path').value; drawRvFeatures();
}
function drawRvFeatures() {
  const r = T.reviewer2(RV.path, [...RV.ticked]);
  $('#rvFeat').innerHTML = `<legend>My proposal already…</legend>${r.applicable.map((a) => `<label class="chk"><input type="checkbox" value="${a.key}"${RV.ticked.has(a.key) ? ' checked' : ''}> ${esc(a.label)}</label>`).join('')}`;
  $('#rvFeat').onchange = (e) => { if (e.target.checked) RV.ticked.add(e.target.value); else RV.ticked.delete(e.target.value); drawRv(); };
  drawRv();
}
function drawRv() {
  const r = T.reviewer2(RV.path, [...RV.ticked]);
  $('#rvOut').innerHTML = `<p class="verdict ${r.objections.some((o) => o.sev === 'major') ? 'exceeds' : r.objections.length ? 'tight' : 'fits'}"><b>${esc(r.verdict)}</b></p>
   ${r.objections.length ? `<ol class="objs">${r.objections.map((o) => `<li><span class="sev ${o.sev}">${o.sev === 'major' ? 'Major' : 'Minor'}</span> ${esc(o.objection)}<br><span class="pre"><b>Pre-empt:</b> ${esc(o.preempt)}</span></li>`).join('')}</ol>` : ''}
   <h4 class="sub">Inherent to this design</h4><ul>${r.inherent.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
   <p class="fine">For a free-text critique of your own non-confidential proposal, use <a href="#prompt/W1">Prompt W1</a>. Never paste a manuscript you are reviewing for a journal.</p>`;
}

/* ---------- 8. Readiness ---------- */
const RD = {};
function renderReadiness() {
  const body = $('#readiness .tool-body');
  body.innerHTML = `<div class="rd-grid"><ul class="rd-list">${T.READINESS.map(([k, label, crit]) => `<li><span>${esc(label)}${crit ? ' <i class="crit">critical</i>' : ''}</span><span class="seg xs" role="radiogroup" aria-label="${esc(label)}">${[['no', 'No'], ['partly', 'Partly'], ['yes', 'Yes']].map(([v, t]) => `<label class="segopt"><input type="radio" name="rd-${k}" value="${v}"${(RD[k] || 'no') === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</span></li>`).join('')}</ul><div id="rdOut" aria-live="polite"></div></div>`;
  body.onchange = (e) => { if (e.target.name?.startsWith('rd-')) { RD[e.target.name.slice(3)] = e.target.value; drawRd(); } }; drawRd();
}
function drawRd() {
  const r = T.readiness(RD);
  $('#rdOut').innerHTML = `<p class="verdict ${r.ready ? 'fits' : r.critical.length ? 'exceeds' : 'tight'}"><b>${esc(r.message)}</b></p>${r.open.length ? `<ul class="flags">${r.open.map((x) => `<li class="${x.critical ? 'major' : 'minor'}"><b>${x.state === 'partly' ? 'Partly' : 'Open'}</b> ${esc(x.label)}</li>`).join('')}</ul>` : ''}`;
}

/* ---------- 07 five checks (transient) ---------- */
const CHECKS = ['No identifiable information or raw records went into any AI tool.', 'Registration, ethics decision and consent are documented as applicable.', 'Every number in the text matches the statistical output and the tables.', 'I opened every reference and confirmed it supports the claim (Prompt P1).', 'I checked the journal’s current AI policy and the AI log is complete.'];
function renderChecks() {
  const body = $('#checks .tool-body'); const n = () => $$('input:checked', body).length;
  body.innerHTML = `<div class="checklist">${CHECKS.map((c, i) => `<label class="chk lg"><input type="checkbox" data-c="${i}"> ${esc(c)}</label>`).join('')}</div><p class="count" id="ckN" aria-live="polite"></p>`;
  const u = () => { $('#ckN').textContent = n() === 5 ? 'All five confirmed. Send it to your supervisor.' : `${n()} of 5 confirmed`; }; body.onchange = u; u();
}

/* ---------- 08 scenarios, paste check, log ---------- */
const SCEN = [
  ['A PubMed search string for supracondylar fractures in children', 'g', 'Nothing about any patient. Run it yourself and record the real counts.'],
  ['Abstracts from five published papers, for a gap analysis', 'a', 'Published material is fine in short excerpts. Check every claim against the paper.'],
  ['Your Results table: aggregate totals and estimates, small cells handled per local rules', 'a', 'Aggregate and verified. The model may word it but must not change a number.'],
  ['A data export with the names column deleted', 'r', 'Dates, ages and diagnoses together can still identify a child. Analyse it in approved software.'],
  ['A radiograph with the hospital logo cropped out', 'r', 'Images carry burnt-in text, metadata and anatomy that identify. Images stay out.'],
  ['A manuscript a journal sent you to peer review', 'r', 'Peer review is confidential. Uploading it can breach the journal’s terms and the authors’ trust.'],
  ['The full story of a rare syndrome in a 7-year-old, in a personal account', 'r', 'A rare condition plus an age can identify a child. Describe it by category only, or use an approved route.'],
  ['Your own unpublished draft, in an AI account your institution has approved for this use', 'a', 'Allowed if the approval covers it and the journal’s policy permits. Disclose the use.'],
  ['A collaborator’s unpublished dataset, “just the summary statistics”', 'r', 'It is not yours to share. Ask the data owner and check the data-sharing agreement first.'],
  ['Reviewer comments on your own paper, pasted into a personal chatbot', 'a', 'Check the journal’s policy first; many treat review correspondence as confidential. Paraphrase or use an approved account.'],
  ['A reference list an AI suggested, copied straight into your draft', 'r', 'AI-suggested references may not exist or may not support the claim. Verify each one (Prompt P3) before it goes anywhere.'],
  ['Turning off chat history, then pasting clinic notes', 'r', 'Privacy settings are not an approval. Clinic notes stay in approved systems.']
];
const SA2 = {};
function renderScenarios() {
  const body = $('#scenarios .tool-body'); const Z = { g: 'Green', a: 'Amber', r: 'Red' };
  const draw = () => {
    const n = Object.keys(SA2).length, c = Object.entries(SA2).filter(([i, a]) => SCEN[i][1] === a).length;
    body.innerHTML = `<p class="count" aria-live="polite">${n ? `${c} of ${n} matched · ${SCEN.length - n} left` : `${SCEN.length} situations`}</p><ol class="scen">${SCEN.map(([s, z, why], i) => { const a = SA2[i]; return `<li class="${a ? `done ${z}` : ''}"><p>${esc(s)}</p>${a ? `<p class="verdict-s"><b>${a === z ? 'Matches' : `You said ${Z[a]}`}: ${Z[z]}.</b> ${esc(why)}</p><button type="button" class="linkbtn" data-undo="${i}">Try again</button>` : `<div class="seg xs" role="group" aria-label="Classify"><button type="button" class="z g" data-i="${i}" data-z="g">Green</button><button type="button" class="z a" data-i="${i}" data-z="a">Amber</button><button type="button" class="z r" data-i="${i}" data-z="r">Red</button></div>`}</li>`; }).join('')}</ol><button type="button" class="btn sm ghost" id="scReset">Reset</button>`;
  };
  body.onclick = (e) => { const z = e.target.closest('[data-z]'), u = e.target.closest('[data-undo]'); if (z) { SA2[z.dataset.i] = z.dataset.z; draw(); body.querySelector(`[data-undo="${z.dataset.i}"]`)?.focus(); } if (u) { delete SA2[u.dataset.undo]; draw(); } if (e.target.id === 'scReset') { Object.keys(SA2).forEach((k) => delete SA2[k]); draw(); } };
  draw();
}
const SYN = 'Master Tan Wei Ming, 7 y, NRIC T1234567J (fictional). Seen 03/02/2026 after a fall at Rosyth Primary School. Ward 76 Bed 12, MRN 2049981. Mother contactable on 9123 4567.\nType III supracondylar fracture, left, CRPP on Day 0. K-wires removed at Week 4.';
function renderPaste() {
  const body = $('#pastecheck .tool-body'); const id = nid('pc');
  body.innerHTML = `<label for="${id}" class="vh">Text to check</label><textarea id="${id}" rows="6" spellcheck="false" placeholder="Paste text you have already judged Green or Amber…"></textarea>
   <div class="row"><button type="button" class="btn sm ghost" id="pcEx">Try a synthetic example</button><button type="button" class="btn sm ghost" id="pcClr">Clear</button></div><div id="pcOut" class="pc-out" aria-live="polite"></div>`;
  const ta = $(`#${id}`);
  const run = () => { const t = ta.value; const h = scan(t); $('#pcOut').innerHTML = !t ? '' : h.length ? `<p><b>${h.reduce((s, x) => s + x.count, 0)} possible identifier${h.length === 1 && h[0].count === 1 ? '' : 's'} found.</b></p><ul class="hits">${h.map((x) => `<li>${esc(x.label)} × ${x.count}</li>`).join('')}</ul><p class="fine">Matched text is not displayed or stored. Remove it at source, not here.</p>` : '<p class="ok-line">No common identifiers found. Still check for rare diagnoses, small numbers and combinations of details.</p>'; };
  ta.oninput = run; $('#pcEx').onclick = () => { ta.value = SYN; run(); }; $('#pcClr').onclick = () => { ta.value = ''; run(); ta.focus(); };
}
const LOG = [];
function renderLog() {
  const body = $('#ailog .tool-body');
  body.innerHTML = `<form id="lgForm" class="lg-form" autocomplete="off"><label class="fld"><span>Date</span><input id="lg-date" type="date" required></label>${sel('lg-stage', 'Stage', CHN.map((c) => [c, c]), CHN[0])}
   <label class="fld"><span>Tool and account type</span><input id="lg-tool" required placeholder="e.g. [tool], institution-approved account"></label><label class="fld"><span>Purpose</span><input id="lg-purpose" required placeholder="e.g. drafted PubMed syntax"></label>
   <label class="fld"><span>How I checked it</span><input id="lg-verify" required placeholder="e.g. ran it in PubMed; recorded counts"></label><button class="btn sm" type="submit">Add row</button></form>
   <div class="mx-scroll" tabindex="0" role="region" aria-label="AI use log"><table class="log"><thead><tr><th scope="col">Date</th><th scope="col">Stage</th><th scope="col">Tool and account</th><th scope="col">Purpose</th><th scope="col">How checked</th><th scope="col"><span class="vh">Delete</span></th></tr></thead><tbody id="lgBody"></tbody></table></div>
   <div class="row"><button type="button" class="btn sm ghost" id="lgCsv">Download CSV</button><button type="button" class="btn sm ghost" id="lgCopy">Copy as table</button><a class="btn sm ghost" href="#prompt/U1">Turn it into a disclosure (U1)</a></div>`;
  const draw = () => { $('#lgBody').innerHTML = LOG.length ? LOG.map((r, i) => `<tr><td>${esc(r.date)}</td><td>${esc(r.stage)}</td><td>${esc(r.tool)}</td><td>${esc(r.purpose)}</td><td>${esc(r.verify)}</td><td><button type="button" class="x" data-del="${i}" aria-label="Delete row ${i + 1}">×</button></td></tr>`).join('') : '<tr class="ex"><td colspan="6">Example: Search · [tool], approved account · drafted PubMed syntax · ran it in PubMed and recorded real counts</td></tr>'; };
  $('#lgForm').onsubmit = (e) => {
    e.preventDefault(); const r = { date: $('#lg-date').value, stage: $('#lg-stage').value, tool: $('#lg-tool').value.trim(), purpose: $('#lg-purpose').value.trim(), verify: $('#lg-verify').value.trim() };
    const c = check({ Tool: r.tool, Purpose: r.purpose, 'How checked': r.verify });
    if (!c.ok) { dialog('Row not added: possible identifiers', `<ul>${c.hits.map((h) => `<li><strong>${esc(h.field)}</strong>: ${esc(h.label)}</li>`).join('')}</ul>`, [['Go back and edit', () => $('#lg-tool').focus(), true]]); return; }
    LOG.push(r); e.target.reset(); draw(); toast('Row added (this tab only)');
  };
  body.addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { LOG.splice(+d.dataset.del, 1); draw(); } });
  const rows = () => [['Date', 'Stage', 'Tool and account', 'Purpose', 'How checked'], ...LOG.map((r) => [r.date, r.stage, r.tool, r.purpose, r.verify])];
  const fields = () => Object.fromEntries(LOG.flatMap((r, i) => [[`Row ${i + 1} tool`, r.tool], [`Row ${i + 1} purpose`, r.purpose], [`Row ${i + 1} check`, r.verify]]));
  $('#lgCsv').onclick = () => guardedDownload('ai-use-log.csv', rows().map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'), fields());
  $('#lgCopy').onclick = () => guardedCopy(rows().map((r) => r.join('\t')).join('\n'), fields(), 'Log copied');
  draw();
}
function renderGov() {
  const rows = [['Ethics review or exemption', 'Whether the project needs review and at what level.', 'Your institution’s review board'], ['Audit or QI registration', 'Recording an audit or improvement project locally.', 'Your department or quality office'], ['Consent, assent or waiver', 'Whether and how individuals agree, or why they need not.', 'Decided within the approval process'], ['Data-access authorisation', 'Permission to access and use specific records or datasets.', 'Data owner or custodian'], ['Publication consent', 'Permission to publish a case or images.', 'Patient or family, per local process'], ['Study registration', 'A public record of a protocol (trials, reviews).', 'Registries; journal expectations']];
  $('#govtable').innerHTML = `<div class="mx-scroll" tabindex="0" role="region" aria-label="Approval processes"><table class="gov"><thead><tr><th scope="col">Process</th><th scope="col">What it decides</th><th scope="col">Who decides</th></tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div><p class="fine">This page never states which of these your project needs, or how long they take. Ask your supervisor (Prompt I1).</p>`;
}

/* ---------- Prompt Studio ---------- */
function renderStudio() {
  $('#pstage').innerHTML = `<option value="">All stages</option><option value="mine">Recommended for my setup</option>${STAGES.map((s, i) => `<option value="${i + 1}">${String(i + 1).padStart(2, '0')} ${esc(s)}</option>`).join('')}`;
  $('#pcat').innerHTML = `<option value="">All topics</option>${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}`;
  $('#ppath').innerHTML = pathOpts('All pathways').map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('');
  $('#pq').oninput = (e) => { ST.q = e.target.value; drawList(); };
  $('#pstage').onchange = (e) => { ST.stage = e.target.value; drawList(); };
  $('#pcat').onchange = (e) => { ST.cat = e.target.value; drawList(); };
  $('#ppath').onchange = (e) => { ST.path = e.target.value; drawList(); };
  $('#plist').onclick = (e) => { const b = e.target.closest('[data-pid]'); if (b) { location.hash = `#prompt/${b.dataset.pid}`; } };
}
function filtered() {
  const q = ST.q.trim().toLowerCase(); const mine = ST.stage === 'mine' ? new Set(recommended(20).map((p) => p.id)) : null;
  return PROMPTS.filter((p) => (!ST.stage || (mine ? mine.has(p.id) : p.stages.includes(Number(ST.stage)))) && (!ST.cat || p.cat === ST.cat) && (!ST.path || p.paths === '*' || p.paths.includes(ST.path))
    && (!q || `${p.id} ${p.title} ${p.purpose} ${p.when} ${CATEGORIES[p.cat]}`.toLowerCase().includes(q)));
}
function drawList() {
  const L = filtered();
  $('#pcount').textContent = `${L.length} of ${PROMPTS.length} prompts`;
  $('#plist').innerHTML = L.length ? L.map((p) => `<li><button type="button" data-pid="${p.id}"${p.id === ST.id ? ' aria-current="true"' : ''}><span>${esc(p.title)}</span></button></li>`).join('') : '<li class="empty">No prompts match. Clear the search or filters.</li>';
}
function valuesOf(id) { return ST.values[id] || (ST.values[id] = {}); }
function currentOpts(p) { const mode = ST.mode && p.modes.includes(ST.mode) ? ST.mode : p.def; return { platform: ST.platform, level: ST.level, mode, values: valuesOf(p.id) }; }
const LEVEL_NAMES = { quick: 'Short', guided: 'Step by step', rigorous: 'Thorough' };
const MODE_NAMES = { coaching: 'Teach me the method', supplied: 'Only use what I paste', verified: 'Search and cite sources' };
function renderDetail(focus = true) {
  const p = P[ST.id]; if (!p) return; const box = $('#pdetail'); const o = currentOpts(p); const v = valuesOf(p.id);
  const related = PROMPTS.filter((x) => x.id !== p.id && (x.cat === p.cat || x.follow === p.id)).slice(0, 3);
  box.innerHTML = `<header class="pd-head"><p class="kicker">${esc(CATEGORIES[p.cat])}</p><h3>${esc(p.title)}</h3><p class="pd-purpose">${esc(p.purpose)}</p><p class="fine">${esc(p.when)} About ${esc(p.effort)}.</p></header>
   <form class="pd-inputs" id="pdForm" autocomplete="off"><h4 class="sub">Fill in</h4>${p.inputs.map((i) => { const id = nid('pi'); const val = esc(v[i.k] || ''); return `<label class="fld" for="${id}"><span>${esc(i.label)}${i.ess ? '' : ' <i>(optional)</i>'}</span>${i.long ? `<textarea id="${id}" data-k="${i.k}" rows="${i.src ? 5 : 3}" placeholder="${esc(i.ph)}">${val}</textarea>` : `<input id="${id}" data-k="${i.k}" type="text" value="${val}" placeholder="${esc(i.ph)}">`}</label>`; }).join('')}
   <div class="row"><button type="button" class="linkbtn" id="pdEx">Fill with an example</button><button type="button" class="linkbtn" id="pdReset">Clear</button></div></form>
   <div class="copybar"><p class="sub">Copy the prompt for</p><div class="row">${Object.entries(PLATFORMS).map(([k, l]) => `<button type="button" class="btn${k === 'universal' ? ' ghost' : ''}" data-copy="${k}">${k === 'universal' ? 'Any AI' : esc(l)}</button>`).join('')}</div>
   <p class="fine">Nothing you type is saved or sent. It is checked for patient identifiers before copying.</p></div>
   <p class="pd-check"><b>Afterwards, check:</b> ${esc(p.verify.join(' '))}</p>
   <details class="why"><summary>Options: length and sources</summary>
     <fieldset class="cfg"><legend>Length</legend><div class="seg sm">${Object.entries(LEVEL_NAMES).map(([k, l]) => `<label class="segopt"><input type="radio" name="cfg-Level" value="${k}"${k === o.level ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
     ${p.modes.length > 1 ? `<fieldset class="cfg"><legend>Sources</legend><div class="seg sm">${p.modes.map((k) => `<label class="segopt"><input type="radio" name="cfg-Evidence" value="${k}"${k === o.mode ? ' checked' : ''}><span>${MODE_NAMES[k]}</span></label>`).join('')}</div></fieldset>` : `<p class="fine">Sources: ${MODE_NAMES[p.modes[0]]}.</p>`}
   </details>
   <details class="why"><summary>See the prompt</summary><pre class="out pv" id="pvText" tabindex="0" aria-label="Prompt preview"></pre></details>
   <details class="why"><summary>Why this prompt works</summary><table class="anat"><tbody>${anatomy(p, o).map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table><p class="fine">Where it can go wrong: ${esc(p.fail.join('; '))}. These templates were tested automatically; they were not run in each AI tool before release.</p></details>
   <p class="pd-next"><b>Next:</b> ${esc(p.next)} <a href="#prompt/${p.follow}">${esc(P[p.follow].title)} →</a></p>
   ${related.length ? `<p class="fine">Related: ${related.map((r) => `<a href="#prompt/${r.id}">${esc(r.title)}</a>`).join(' · ')}</p>` : ''}`;
  const upd = () => { $('#pvText').textContent = compose(p, { ...currentOpts(p), platform: ST.platform }); };
  box.querySelectorAll('.cfg').forEach((f) => { f.onchange = (e) => { if (e.target.name === 'cfg-Level') ST.level = e.target.value; if (e.target.name === 'cfg-Evidence') ST.mode = e.target.value; upd(); }; });
  $('#pdForm').oninput = (e) => { const k = e.target.dataset.k; if (k) { v[k] = e.target.value; clearTimeout(upd.t); upd.t = setTimeout(upd, 150); } };
  $('#pdEx').onclick = () => { Object.assign(v, p.ex); renderDetail(false); toast('Example filled in (made-up content)'); };
  $('#pdReset').onclick = () => { ST.values[p.id] = {}; renderDetail(false); };
  const fieldMap = () => Object.fromEntries(p.inputs.map((i) => [i.label, v[i.k] || '']));
  const focusFirst = () => $('#pdForm input, #pdForm textarea')?.focus();
  box.querySelector('.copybar').onclick = (e) => {
    const b = e.target.closest('[data-copy]'); if (!b) return; ST.platform = b.dataset.copy; upd();
    const name = b.dataset.copy === 'universal' ? 'any AI' : PLATFORMS[b.dataset.copy];
    // Privacy before completeness: identifiers are checked first.
    if (!check(fieldMap()).ok) return guardedCopy('', fieldMap(), '', focusFirst);
    const go = () => guardedCopy(compose(p, currentOpts(p)), fieldMap(), `Copied for ${name}. Paste it into the chat.`, focusFirst);
    const miss = missingEssentials(p, v);
    if (!miss.length) return go();
    dialog('Some boxes are empty', `<p>These are still empty:</p><ul>${miss.map((m) => `<li>${esc(m)}</li>`).join('')}</ul><p class="fine">You can copy anyway; empty boxes appear as [TO FILL: …] for you to complete in the chat.</p>`,
      [['Fill them in', focusFirst, true], ['Copy anyway', go]]);
  };
  upd(); drawList();
  if (focus) box.focus({ preventScroll: true });
}

/* ---------- Pathways ---------- */
/* ---------- Hub: one page, study type → time sliders → prompts ---------- */
// Planning can start at once; data access waits for approval. The approvals step is a checkpoint, with a wait the
// student sets (audit item 07, 25 Dec 2026; it replaces the 16 Dec wording that assumed approval was in place).
const HUB = { type: 'scoping', ai: 'chatgpt', months: 6, hours: 6, wait: 0, start: nextMonday() };
const HUB_STEPS = [
  ['Find a gap and sharpen your question', 'ABCDE', ['E5', 'D3', 'C1', 'C2']],
  ['Plan the study', 'HK', ['H1', 'K1']],
  ['Confirm approval before any data', 'I', ['I1']],
  ['Collect or find the data', 'EFGJ', ['J1']],
  ['Analyse', 'LMO', ['L1', 'M1']],
  ['Write it up', 'NPW', ['N1', 'N2', 'P1']],
  ['Submit and present', 'QRST', ['Q1', 'R1', 'T1']]
];
const SKIP = new Set(['A3', 'U3']); // role and authorship talks are not part of the quick path
function hubSteps(p) {
  const used = new Set();
  return HUB_STEPS.map(([name, cats, dflt], i) => {
    const own = p.prompts.filter((id) => cats.includes(id[0]) && !SKIP.has(id) && !(i === 0 && id[0] === 'E' && id !== 'E5'));
    const main = [...new Set([...(i === 0 ? dflt : []), ...own, ...(i === 0 ? [] : dflt)])].filter((id) => !used.has(id)).slice(0, 5);
    main.forEach((id) => used.add(id));
    const more = PROMPTS.filter((x) => cats.includes(x.cat) && !used.has(x.id) && !SKIP.has(x.id) && (x.paths === '*' || x.paths.includes(p.id)) && (i !== 0 || x.cat !== 'E' || x.id === 'E5')).map((x) => x.id);
    more.forEach((id) => used.add(id));
    return { name, main, more };
  });
}
function renderHub() {
  $('#typePick').innerHTML = `<label class="type-select-label" for="hub-type">Study type</label><select id="hub-type" name="hubtype" aria-describedby="hub-type-description">${PATHWAYS.map((p) => `<option value="${esc(p.id)}"${p.id === HUB.type ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select><p id="hub-type-description" class="fine"></p>`;
  $('#typePick').onchange = (e) => { if (e.target.name === 'hubtype' && PW[e.target.value]) { HUB.type = e.target.value; drawHub(); document.title = `${PW[HUB.type].name} · OrthoSG Research`; if (location.hash !== `#pathway/${HUB.type}`) history.replaceState(null, '', `#pathway/${HUB.type}`); } };
  $$('input[name=hubai]').forEach((r) => { r.onchange = () => { HUB.ai = r.value; ST.platform = r.value; toast(`Prompts will be formatted for ${r.value === 'universal' ? 'any AI' : PLATFORMS[r.value]}`); }; });
  drawHub();
}
function drawHub() {
  const p = PW[HUB.type]; const box = $('#hubPanel'); const steps = hubSteps(p);
  $('#hub-type-description').textContent = p.student;
  const row = (id) => `<li class="pr"><div><b>${esc(P[id].title)}</b><span>${esc(P[id].purpose)}</span></div><div class="pr-act"><button type="button" class="btn sm" data-cp="${id}">Copy</button><a class="linkbtn" href="#prompt/${id}">Fill in first</a></div></li>`;
  box.innerHTML = `<h2 class="hub-h"><span class="hn">2</span> Plan your time</h2>
   <div class="dash">
     <div class="sliders">
       <label class="sl"><span>Months available <output id="o-m">${HUB.months}</output></span><input type="range" id="s-m" min="3" max="12" step="1" value="${HUB.months}"></label>
       <label class="sl"><span>Hours a week <output id="o-h">${HUB.hours}</output></span><input type="range" id="s-h" min="2" max="20" step="1" value="${HUB.hours}"></label>
       <label class="sl"><span>Approval wait, weeks <output id="o-w">${HUB.wait}</output></span><input type="range" id="s-w" min="0" max="26" step="1" value="${HUB.wait}"></label>
       <label class="sl"><span>Start date</span><input type="date" id="s-d" value="${HUB.start}"></label>
     </div>
     <div class="kpis"><div><small>Finish around</small><strong id="k-end"></strong></div><div><small>Work needed</small><strong id="k-wk"></strong></div><div><small>Time you have</small><strong id="k-av"></strong></div></div>
     <p class="verdict" id="k-v"></p>
     <div class="tl" id="k-tl"></div>
     <p class="fine">Rough estimates for a ${esc(p.name.toLowerCase())}, not a promise of approval. Ask your supervisor what approval or waiver you need and how long it takes. Do not open, collect or extract data until it is confirmed in writing.</p>
   </div>
   <h2 class="hub-h"><span class="hn">3</span> Copy your prompts</h2>
   <p class="fine">Copy pastes a ready prompt for ${'<span id="aiName"></span>'}; fill in the [TO FILL] parts in the chat. Or press “Fill in first” to type your details here.</p>
   <ol class="hsteps">${steps.map((s, i) => `<li><h3><span class="sn">${i + 1}</span>${esc(s.name)} <small class="sdate" data-step="${i}"></small></h3><ul class="prl">${s.main.map(row).join('')}</ul>${s.more.length ? `<details class="morep"><summary>${s.more.length} more prompt${s.more.length > 1 ? 's' : ''} for this step</summary><ul class="prl">${s.more.map(row).join('')}</ul></details>` : ''}</li>`).join('')}</ol>
   <details class="why about"><summary>About ${esc(p.name.toLowerCase())}</summary><p>${esc(p.def)}</p><p class="pex"><b>Example:</b> ${esc(p.example)}</p>
     <div class="fit"><div><h4>Good choice when</h4><p>${esc(p.choose)}</p></div><div><h4>Think again if</h4><p>${esc(p.avoid)}</p></div></div>
     <h4 class="sub">Ask your supervisor</h4><ul>${p.supervisor.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
     <h4 class="sub">Watch out for</h4><ul>${[...p.biases, ...p.failures].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
     <h4 class="sub">Reporting guideline</h4><p>${p.guidelines.map((g) => `<a href="${esc(G[g].link)}" rel="noopener" target="_blank">${esc(G[g].acr)}</a>`).join(' · ') || 'Ask your supervisor.'}</p></details>`;
  $('#aiName').textContent = HUB.ai === 'universal' ? 'any AI' : PLATFORMS[HUB.ai];
  const upd = () => {
    HUB.months = +$('#s-m').value; HUB.hours = +$('#s-h').value; HUB.start = $('#s-d').value || HUB.start; HUB.wait = +$('#s-w').value; $('#o-w').textContent = HUB.wait;
    $('#o-m').textContent = HUB.months; $('#o-h').textContent = HUB.hours;
    const r = T.plan({ path: p.id, months: HUB.months, hours: HUB.hours, start: new Date(`${HUB.start}T00:00:00Z`), wait: HUB.wait });
    const ph = Object.fromEntries(r.phases.map((x) => [x.k, x]));
    const seq = [ph.q, ph.p, ph.w, ph.d, ph.a, ph.x];
    const total = Math.max(r.totalWeeks, r.availableWeeks) || 1;
    $('#k-end').textContent = ph.x.end; $('#k-wk').textContent = `${Math.round(r.totalWeeks)} weeks`; $('#k-av').textContent = `${Math.round(r.availableWeeks)} weeks`;
    $('#k-v').className = `verdict ${r.verdict}`;
    $('#k-v').textContent = { fits: 'This fits your time, with some room for delays.', tight: 'This is tight. Add a few hours a week or narrow the question.', exceeds: 'This will not fit. Add hours, add months, or narrow the question.' }[r.verdict];
    $('#k-tl').innerHTML = seq.map((x, i) => `<div class="tlr"><span class="tll">${esc(HUB_STEPS[i][0].split(' ').slice(0, 3).join(' '))}</span><span class="tlt"><span class="tlb s${i}" style="left:${(x.startW / total) * 100}%;width:${Math.max(1, (x.weeks / total) * 100)}%"></span></span><span class="tld">${esc(x.start)} – ${esc(x.end)}</span></div>`).join('')
      + `<div class="tlr tla" aria-hidden="true"><span></span><span class="tlt"><span class="tle" style="left:${(r.availableWeeks / total) * 100}%">your time ends</span></span><span></span></div>`;
    $$('.sdate', box).forEach((el, i) => { el.textContent = i === 2 && !HUB.wait ? 'set your approval wait above' : i < 6 ? `${seq[i].start} – ${seq[i].end}` : `after ${ph.x.end}`; });
  };
  box.querySelector('.dash').oninput = upd; upd();
  box.onclick = (e) => {
    const b = e.target.closest('[data-cp]'); if (!b) return;
    const pr = P[b.dataset.cp]; const name = HUB.ai === 'universal' ? 'your AI tool' : PLATFORMS[HUB.ai];
    guardedCopy(compose(pr, { platform: HUB.ai, level: 'guided', mode: pr.def, blank: true }), {}, `Copied. Paste into ${name} and fill in the [TO FILL] parts.`);
    b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1800);
  };
}

/* ---------- Examples, standards, FAQ ---------- */
function renderExamples() {
  $('#exlist').innerHTML = EXAMPLES.map((e, i) => `<details class="ex" id="${e.id}"${i === 0 ? ' open' : ''}><summary><span class="pn">${String(i + 1).padStart(2, '0')}</span><span class="pt">${esc(e.title)}</span><span class="pk">${esc(PW[e.path].name)}</span></summary>
   <dl class="exdl">${[['Research question', e.question], ['Design justification', e.design], ['Feasibility', e.feasibility], ['Data requirements', e.data], ['Potential bias', e.bias], ['Analysis plan', e.analysis], ['Approvals to verify', e.approvals]].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}
   <div><dt>Expected deliverables</dt><dd>${esc(e.deliverables.join(' · '))}</dd></div><div><dt>Supervisor discussion</dt><dd><ul>${e.supervisor.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></dd></div></dl>
   <ul class="chips">${e.prompts.map((id) => `<li><a class="chip" href="#prompt/${id}"><b>${id}</b> ${esc(P[id].title)}</a></li>`).join('')}</ul><p><a href="#pathway/${e.path}">Open the ${esc(PW[e.path].name.toLowerCase())} pathway →</a></p></details>`).join('');
}
function renderStandards() {
  $('#checkedOn').textContent = CHECKED_ON;
  $('#distinctions').innerHTML = `<div class="mx-scroll dist" tabindex="0" role="region" aria-label="Layers of research standards"><table class="gov"><thead><tr><th scope="col">Layer</th><th scope="col">What it is for</th><th scope="col">Where to look</th></tr></thead><tbody>${DISTINCTIONS.map(([a, b, c]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td><td>${esc(c)}</td></tr>`).join('')}</tbody></table></div>`;
  const box = $('#registry');
  box.innerHTML = `<div class="reg-bar"><label class="rs-find"><span class="vh">Filter standards</span><input id="rgq" type="search" placeholder="Filter: STROBE, trials, AI, reliability…"></label>${sel('rgt', 'Type', [['', 'All types'], ...Object.entries(GTYPES)], '')}</div><div class="mx-scroll" tabindex="0" role="region" aria-label="Standards registry"><table class="reg"><thead><tr><th scope="col">Standard</th><th scope="col">Type</th><th scope="col">For</th><th scope="col">Version</th><th scope="col">Status</th></tr></thead><tbody id="rgBody"></tbody></table></div>`;
  const draw = () => { const q = $('#rgq').value.toLowerCase(), t = $('#rgt').value; $('#rgBody').innerHTML = GUIDELINES.filter((g) => (!t || g.type === t) && (!q || `${g.acr} ${g.for} ${g.version}`.toLowerCase().includes(q))).map((g) => `<tr><th scope="row"><a href="${esc(g.link)}" rel="noopener" target="_blank">${esc(g.acr)}</a>${g.cite ? `<small>${esc(g.cite)}</small>` : ''}</th><td>${esc(GTYPES[g.type])}</td><td>${esc(g.for)}${g.note ? `<small>${esc(g.note)}</small>` : ''}</td><td>${esc(g.version)}</td><td><span class="st ${g.status}">${g.status === 'verified' ? `Verified ${esc(CHECKED_ON)}` : 'Verify before citing'}</span></td></tr>`).join(''); };
  $('#rgq').oninput = draw; $('#rgt').onchange = draw; draw();
}
const FAQS = [
  ['I have never done research. Where do I start?', 'Use door A on the opening page, or ask your supervisor about a reliability study, an audit, a focused scoping review or a supervised case report. Pick something you can finish within your posting.'],
  ['Can I use a personal ChatGPT, Gemini or Claude account?', 'Only for Green tasks and only if your institution and the journal allow it. Switching off chat history or training does not make a tool approved. Unpublished drafts, reviewer correspondence and anything confidential need an approved route.'],
  ['If I delete names, can AI analyse my spreadsheet?', 'No. Dates, ages and diagnoses together can identify a child. Run statistics in approved software and share only aggregate, verified results.'],
  ['Will using AI get my paper rejected?', 'Undisclosed use, invented references and invented numbers are the problems. Read the journal’s current AI policy, keep the log on this page and disclose as required. Authors answer for every claim.'],
  ['Can AI count my PRISMA flow or run the meta-analysis?', 'No. Language models miscount and can invent pooled estimates. Use screening software for counts and statistical software for analysis; use Prompt O3 only to check arithmetic you supply.'],
  ['How is authorship decided?', 'By your team, using criteria such as ICMJE’s. Agree roles early and revisit them as work changes (Prompts A3 and U3). AI tools are never authors.'],
  ['Does a chart review or audit need ethics review?', 'Only your institution can decide. Ask before opening any record (Prompt I1). This page deliberately does not state rules, thresholds or timelines.'],
  ['Exams are coming and I am behind. What now?', 'Tell your supervisor early with Prompt V3: what is done, what is late, and two realistic options.'],
  ['I pasted something I should not have. What do I do?', 'Stop using that chat, delete it if the tool allows (deletion may not remove it from the provider’s systems), tell your supervisor the same day and report it through your institution’s process.'],
  ['Have these prompts been tested in ChatGPT, Claude and Gemini?', 'The templates are tested automatically for structure, safeguards and every platform, level and mode combination. They were not run in those models as part of release testing. Review every answer you get.']
];
function renderFaq() { $('#faqs').innerHTML = FAQS.map(([q, a]) => `<details class="f"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join(''); }

/* ---------- legacy v2.4 localStorage clean-up ---------- */
function legacyCheck() {
  let keys = []; try { keys = Object.keys(localStorage).filter((k) => k.startsWith('rp23_')); } catch (e) { return; }
  if (!keys.length) return;
  let log = []; try { log = JSON.parse(localStorage.getItem('rp23_log') || '[]') || []; } catch (e) { log = []; }
  const n = $('#legacyNote'); n.hidden = false;
  n.innerHTML = `<div class="wrap"><p><b>The previous version of this page saved prompt fields${log.length ? ' and an AI log' : ''} in this browser.</b> The new studio saves nothing. ${log.length ? 'Download your old log first if you need it, then remove the stored data.' : 'You can remove the stored data now.'}</p><div class="row">${log.length ? '<button type="button" class="btn sm ghost" id="lgOld">Download old AI log</button>' : ''}<button type="button" class="btn sm" id="lgRm">Remove stored data</button><button type="button" class="linkbtn" id="lgLater">Not now</button></div></div>`;
  if (log.length) $('#lgOld').onclick = () => { const rows = [['Date', 'Stage', 'Tool', 'Purpose', 'Verification'], ...log.map((r) => [r.date, r.stage, r.tool, r.purpose, r.verify])]; guardedDownload('ai-usage-log-previous.csv', rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n'), Object.fromEntries(log.flatMap((r, i) => [[`Old row ${i + 1}`, `${r.tool} ${r.purpose} ${r.verify}`]]))); };
  $('#lgRm').onclick = () => { keys.forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }); n.hidden = true; toast('Stored data from the previous version removed'); };
  $('#lgLater').onclick = () => { n.hidden = true; };
}

/* ---------- router ---------- */
const TITLES = { home: 'OrthoSG Research Studio · Your research project, step by step', idea: 'From idea to question', prompts: 'Prompts', pathways: 'Study types', integrity: 'Safe AI use', toolkit: 'Toolkit', faq: 'Questions students ask' };
// Old v2.4 and v3 draft addresses → where that content now lives (view, toolkit drawer to open).
const LEGACY_VIEW = { safety: ['integrity'], start: ['idea'], design: ['idea'], plan: ['toolkit', 'k-plan'], evidence: ['toolkit', 'k-matrix'], analyse: ['toolkit', 'k-stats'], write: ['toolkit', 'k-reviewer'], submit: ['toolkit', 'k-ready'], examples: ['toolkit', 'k-examples'], standards: ['toolkit', 'k-standards'] };
let first = true;
function route() {
  let h = decodeURIComponent(location.hash.slice(1)); let view = 'home'; let arg = null; let drawer = null;
  const lp = h.match(/^p-(\d)-(\d)$/); if (lp) { const nu = LEGACY[`${lp[1]}.${lp[2]}`]; if (nu) { history.replaceState(null, '', `#prompt/${nu}`); h = `prompt/${nu}`; } }
  if (LEGACY_VIEW[h]) { [h, drawer] = LEGACY_VIEW[h]; }
  if (/^prompt\/[A-W]\d$/.test(h) && P[h.split('/')[1]]) { view = 'prompts'; arg = h.split('/')[1]; }
  else if (/^prompts\/stage\/[1-8]$/.test(h)) { view = 'prompts'; }
  else if (/^pathway\/[a-z]+$/.test(h) && PW[h.split('/')[1]]) { view = 'home'; if (HUB.type !== h.split('/')[1]) { HUB.type = h.split('/')[1]; const r = $('#hub-type'); if (r) r.value = HUB.type; drawHub(); } $$('.view').forEach((v) => v.classList.toggle('on', v.id === 'home')); if (!first) { $('#hubPanel').scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); } first = false; document.title = `${PW[HUB.type].name} · OrthoSG Research`; return; }
  else if (h === 'pathways') { view = 'home'; }
  else if (/^ex-[a-z]+$/.test(h)) { view = 'toolkit'; drawer = 'k-examples'; arg = h; }
  else if (document.getElementById(h)?.classList.contains('view')) view = h;
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === view));
  $$('.rs-rail a').forEach((a) => { const t = a.getAttribute('href').slice(1); if (t === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (view === 'prompts') { if (arg) ST.id = arg; renderDetail(!!arg && !first); }
  if (drawer) { const d = document.getElementById(drawer); if (d) d.open = true; }
  if (view === 'toolkit' && arg) { const d = document.getElementById(arg); if (d) d.open = true; }
  document.title = `${view === 'prompts' && arg ? `${P[arg].title} · Prompts` : view === 'pathways' && arg ? PW[arg].name : TITLES[view] || TITLES.home}${view === 'home' ? '' : ' · OrthoSG Research'}`;
  if (!first) {
    const target = (view === 'prompts' && arg) ? $('#pdetail') : drawer ? document.getElementById(drawer) : $(`#${view} h1, #${view} h2`);
    if (target) { if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); if (arg || drawer) target.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); else window.scrollTo({ top: 0, behavior: 'auto' }); }
  }
  first = false;
}

/* ---------- boot ---------- */
function boot() {
  ST.level = 'guided';
  renderQB(); renderNav(); renderPlanner(); renderMeeting(); renderMatrix(); renderStats(); renderReviewer(); renderReadiness(); renderChecks();
  renderScenarios(); renderPaste(); renderLog(); renderGov(); renderStudio(); renderHub(); renderExamples(); renderStandards(); renderFaq();
  $$('.static-list').forEach((x) => x.remove());
  addEventListener('hashchange', route); route(); legacyCheck();
  document.documentElement.classList.add('ready');
}
boot();
