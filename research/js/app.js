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

/* ---------- route map (signature illustration) ---------- */
// One continuous line from a question mark to a manuscript. Stations sit on a gentle wave with labels to the right,
// so the line never crosses text. Diamonds are the four supervisor gates. Each station links to its chapter.
const DELIV = ['A structured question', 'A defensible design', 'Dated plan and approvals', 'Search log and evidence table', 'Analysis plan and results', 'Draft that survives Reviewer 2', 'Submission package', 'Honest AI use, disclosed'];
const GATE_AFTER = [0, 2, 4, 5]; const GATE_T = ['Worth asking?', 'Can we start?', 'Do the numbers hold?', 'Ready to send?'];
const STN = Array.from({ length: 8 }, (_, i) => [84 + 30 * Math.sin(i * 1.05), 104 + i * 62]);
function renderMap() {
  const svg = $('#routemap'); const pts = [[84, 40], ...STN, [84, 610]];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; const my = (y0 + y1) / 2; d += ` C${x0.toFixed(1)},${my} ${x1.toFixed(1)},${my} ${x1.toFixed(1)},${y1}`; }
  const here = Number(S.stage) || 0;
  svg.setAttribute('viewBox', '0 0 420 660');
  svg.innerHTML = `
  <defs><pattern id="trab" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 8h16" stroke="#e1e6e7" stroke-width="1"/></pattern></defs>
  <rect width="420" height="660" rx="18" fill="#fff"/><rect width="420" height="660" rx="18" fill="url(#trab)"/>
  <path class="route-bg" d="${d}"/><path class="route" id="routePath" d="${d}"/>
  <g class="glyph-q" transform="translate(84 40)" aria-hidden="true"><circle r="22"/><text y="9" text-anchor="middle">?</text></g>
  <text class="map-end" x="130" y="46">Curiosity</text>
  ${GATE_AFTER.map((a, n) => { const [x0, y0] = STN[a], [x1, y1] = STN[a + 1]; const x = (x0 + x1) / 2, y = (y0 + y1) / 2; return `<g class="gate" aria-hidden="true"><rect x="${x - 7}" y="${y - 7}" width="14" height="14" transform="rotate(45 ${x} ${y})"/><text x="152" y="${y + 4}">Gate ${n + 1} · ${GATE_T[n]}</text></g>`; }).join('')}
  ${STN.map(([x, y], i) => `<a href="#${CH[i]}" class="stn${here === i + 1 ? ' here' : ''}" aria-label="${esc(`${String(i + 1).padStart(2, '0')} ${CHN[i]}: ${DELIV[i]}`)}${here === i + 1 ? ' (you are here)' : ''}">
    <rect class="hit" x="${x - 20}" y="${y - 22}" width="${330 - x}" height="44" rx="8"/>
    <circle cx="${x}" cy="${y}" r="15"/><text class="stn-n" x="${x}" y="${y + 4}" text-anchor="middle">${String(i + 1).padStart(2, '0')}</text>
    <text class="stn-l" x="130" y="${y - 1}">${esc(CHN[i])}</text><text class="stn-d" x="130" y="${y + 16}">${here === i + 1 ? 'You are here · ' : ''}${esc(DELIV[i])}</text></a>`).join('')}
  <g class="glyph-paper" transform="translate(64 588)" aria-hidden="true"><rect x="2" y="8" width="34" height="44" rx="3"/><rect x="8" y="0" width="34" height="44" rx="3"/><path d="M15 12h20M15 19h20M15 26h14"/></g>
  <text class="map-end" x="130" y="618">Publication</text>`;
  if (!reduced() && !renderMap.done) { const p = $('#routePath'); const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; requestAnimationFrame(() => { p.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.4,.1,.2,1)'; p.style.strokeDashoffset = 0; }); }
  renderMap.done = true;
}

/* ---------- doors ---------- */
function renderDoors() {
  const btn = $('[data-door="project"]'); const box = $('#stagepick');
  box.innerHTML = `<p class="fine">Where are you now?</p><ol>${CHN.map((n, i) => `<li><a href="#${CH[i]}" data-setstage="${i + 1}"><b>${String(i + 1).padStart(2, '0')}</b> ${esc(n)}</a></li>`).join('')}</ol>`;
  btn.onclick = () => { const open = box.hidden; box.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) box.querySelector('a').focus(); };
  box.addEventListener('click', (e) => { const a = e.target.closest('[data-setstage]'); if (a) { S.stage = a.dataset.setstage; syncSetup(); } });
}

/* ---------- setup (personalisation) ---------- */
const sel = (id, label, opts, val, extra = '') => `<label class="fld"><span>${label}</span><select id="${id}" ${extra}>${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const pathOpts = (blank = 'Not sure yet') => [['', blank], ...GROUPS.flatMap((g) => PATHWAYS.filter((p) => p.group === g).map((p) => [p.id, `${p.n}. ${p.name}`]))];
function renderSetup() {
  const f = $('#setupForm');
  f.innerHTML = [
    sel('su-exp', 'Research experience', [['', 'Choose'], ['first', 'First project'], ['some', 'Some experience'], ['experienced', 'Experienced']], S.experience),
    sel('su-path', 'Study design or pathway', pathOpts(), S.path),
    sel('su-stage', 'Research stage', [['', 'Choose'], ...CHN.map((n, i) => [String(i + 1), `${String(i + 1).padStart(2, '0')} ${n}`])], S.stage),
    sel('su-months', 'Project duration', [['3', 'About 3 months'], ['4', '4 months'], ['5', '5 months'], ['6', 'About 6 months'], ['9', '9 months'], ['12', '12 months']], S.months),
    `<label class="fld"><span>Hours per week</span><input id="su-hours" type="number" min="1" max="40" inputmode="numeric" value="${esc(S.hours)}"></label>`,
    sel('su-platform', 'AI platform', Object.entries(PLATFORMS), S.platform),
    sel('su-level', 'Prompt sophistication', [['', 'Match my experience'], ...Object.entries(LEVELS)], S.level),
    sel('su-mode', 'Evidence mode', [['', 'Prompt default'], ...Object.entries(MODES)], S.mode),
    sel('su-deliv', 'Desired deliverable', [['', 'Choose'], ['protocol', 'Protocol'], ['manuscript', 'Manuscript'], ['abstract', 'Conference abstract or poster'], ['audit', 'Audit or QI report'], ['learning', 'Learning only']], S.deliverable),
    `<fieldset class="fld res"><legend>Available resources</legend>${[['supervisor', 'Regular supervisor time'], ['statistician', 'A statistician'], ['librarian', 'A librarian'], ['dataset', 'An existing dataset'], ['aiAccount', 'An institution-approved AI account']].map(([v, t]) => `<label class="chk"><input type="checkbox" value="${v}"${S.resources.includes(v) ? ' checked' : ''}> ${t}</label>`).join('')}</fieldset>`
  ].join('');
  f.oninput = f.onchange = () => {
    S.experience = $('#su-exp').value; S.path = $('#su-path').value; S.stage = $('#su-stage').value; S.months = $('#su-months').value;
    S.hours = String(Math.min(40, Math.max(1, Number($('#su-hours').value) || 6))); S.platform = $('#su-platform').value; S.level = $('#su-level').value; S.mode = $('#su-mode').value;
    S.deliverable = $('#su-deliv').value; S.resources = $$('.res input:checked', f).map((x) => x.value);
    ST.platform = S.platform; ST.level = defaultLevel(); ST.mode = S.mode || null;
    syncSetup(false);
  };
}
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
function syncSetup(rerenderForm = true) {
  if (rerenderForm) renderSetup();
  const bits = [S.experience && { first: 'First project', some: 'Some experience', experienced: 'Experienced' }[S.experience], S.path && PW[S.path].name, S.stage && CHN[S.stage - 1], `${S.months} months`, `${S.hours} h/week`, PLATFORMS[S.platform]].filter(Boolean);
  $('#setupSum').textContent = S.experience || S.path || S.stage ? bits.join(' · ') : 'Optional. Tell the studio about your project and it will recommend prompts, milestones and a next action.';
  const na = $('#nextAction');
  if (!(S.path || S.stage)) { na.innerHTML = ''; } else {
    const rec = recommended(4); const st = Number(S.stage) || 1; const pw = S.path ? PW[S.path] : null;
    const next = pw && st <= 3 ? pw.next : `Open chapter ${String(st).padStart(2, '0')}: ${CHN[st - 1]}.`;
    na.innerHTML = `<p class="kicker">Recommended for your setup</p><p class="na-next"><strong>Next action:</strong> ${esc(next)} <a href="#${CH[st - 1]}">Go to chapter ${String(st).padStart(2, '0')} →</a></p>
      <ul class="chips">${rec.map((p) => `<li><a class="chip" href="#prompt/${p.id}"><b>${p.id}</b> ${esc(p.title)}</a></li>`).join('')}</ul>`;
  }
  renderMap(); renderStagePrompts(); if (S.path) { const ps = $('#pl-path'); if (ps && !ps.dataset.touched) { ps.value = S.path; } }
  const pm = $('#pl-months'); if (pm && !pm.dataset.touched) pm.value = S.months; const ph = $('#pl-hours'); if (ph && !ph.dataset.touched) ph.value = S.hours;
  const pe = $('#pl-exp'); if (pe && S.experience && !pe.dataset.touched) pe.value = S.experience;
  if ($('#planner .tool-body').childElementCount) updatePlan();
  if (ST.id && $('#pdetail').childElementCount) renderDetail(false);
}

/* ---------- stage prompt shelves ---------- */
function renderStagePrompts() {
  $$('.stage-prompts').forEach((box) => {
    const st = Number(box.dataset.stage);
    let list = PROMPTS.filter((p) => p.stages.includes(st));
    if (S.path) list.sort((a, b) => ((b.paths === '*' ? 0 : b.paths.includes(S.path) ? 1 : -1) - (a.paths === '*' ? 0 : a.paths.includes(S.path) ? 1 : -1)));
    box.innerHTML = `<h3 class="sub">Prompts for this stage</h3><ul class="chips">${list.slice(0, 10).map((p) => `<li><a class="chip" href="#prompt/${p.id}"><b>${p.id}</b> ${esc(p.title)}</a></li>`).join('')}</ul>${list.length > 10 ? `<p class="more"><a href="#prompts/stage/${st}">All ${list.length} prompts for this stage →</a></p>` : ''}`;
  });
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
  body.innerHTML = `<div class="nv-grid"><form id="nvForm">${q('aim', 'What are you trying to establish?', T.AIMS.map(([k, l]) => [k, l]))}${Object.entries(T.NAV_Q).map(([k, [l, o]]) => q(k, l, o)).join('')}<div class="row"><button type="button" class="btn sm ghost" id="nvReset">Reset answers</button></div></form>
  <div class="nv-out" id="nvOut" aria-live="polite"></div></div>`;
  $('#nvForm').onchange = (e) => { const n = e.target.name?.replace('nv-', ''); if (n) { NV.a[n] = e.target.value; drawNav(); } };
  $('#nvReset').onclick = () => { NV.a = {}; renderNav(); };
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
  $('#pcat').innerHTML = `<option value="">All categories</option>${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}">${k}. ${esc(v)}</option>`).join('')}`;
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
  $('#plist').innerHTML = L.length ? L.map((p) => `<li><button type="button" data-pid="${p.id}"${p.id === ST.id ? ' aria-current="true"' : ''}><b>${p.id}</b><span>${esc(p.title)}</span><i>${esc(p.effort)}</i></button></li>`).join('') : '<li class="empty">No prompts match. Clear the search or filters.</li>';
}
function valuesOf(id) { return ST.values[id] || (ST.values[id] = {}); }
function currentOpts(p) { const mode = ST.mode && p.modes.includes(ST.mode) ? ST.mode : p.def; return { platform: ST.platform, level: ST.level, mode, values: valuesOf(p.id) }; }
function renderDetail(focus = true) {
  const p = P[ST.id]; if (!p) return; const box = $('#pdetail'); const o = currentOpts(p); const v = valuesOf(p.id);
  const seg = (name, entries, cur, dis = () => false, why = () => '') => `<fieldset class="cfg"><legend>${name}</legend><div class="seg sm">${entries.map(([k, l]) => `<label class="segopt${dis(k) ? ' off' : ''}"${dis(k) ? ` title="${esc(why(k))}"` : ''}><input type="radio" name="cfg-${name}" value="${k}"${k === cur ? ' checked' : ''}${dis(k) ? ' disabled' : ''}><span>${esc(l)}</span></label>`).join('')}</div></fieldset>`;
  const related = PROMPTS.filter((x) => x.id !== p.id && (x.cat === p.cat || x.follow === p.id)).slice(0, 4);
  box.innerHTML = `<header class="pd-head"><p class="kicker">${p.cat} · ${esc(CATEGORIES[p.cat])}</p><h3><span class="pid">${p.id}</span> ${esc(p.title)}</h3><p class="pd-purpose">${esc(p.purpose)}</p></header>
   <dl class="pd-meta"><div><dt>When to use</dt><dd>${esc(p.when)}</dd></div><div><dt>Effort</dt><dd>${esc(p.effort)} to fill in, plus checking</dd></div><div><dt>Expected output</dt><dd>${esc(p.out.join('; '))}</dd></div><div><dt>You must verify</dt><dd>${esc(p.verify.join(' '))}</dd></div></dl>
   <div class="cfgs">${seg('Platform', Object.entries(PLATFORMS), o.platform)}${seg('Level', Object.entries(LEVELS), o.level)}${seg('Evidence', Object.entries(MODES), o.mode, (k) => !p.modes.includes(k), (k) => k === 'verified' ? 'This task works on your own material, so outside research is not used.' : 'Not suitable for this task.')}${Object.keys(MODES).filter((k) => !p.modes.includes(k)).length ? `<p class="fine cfg-note">Not available for this task: ${Object.keys(MODES).filter((k) => !p.modes.includes(k)).map((k) => MODES[k]).join(', ')}. ${p.modes.length === 1 && p.modes[0] === 'supplied' ? 'It works only on material you supply.' : p.modes.length === 1 ? 'It teaches method rather than reporting evidence.' : 'It works on your own material or as coaching, not as a literature search.'}</p>` : ''}</div>
   <form class="pd-inputs" id="pdForm" autocomplete="off"><h4 class="sub">Your inputs <span class="fine">· essential fields marked ●</span></h4>${p.inputs.map((i) => { const id = nid('pi'); const val = esc(v[i.k] || ''); return `<label class="fld" for="${id}"><span>${i.ess ? '● ' : ''}${esc(i.label)}${i.src ? ' <i>(source material)</i>' : ''}</span>${i.long ? `<textarea id="${id}" data-k="${i.k}" rows="${i.src ? 5 : 3}" placeholder="${esc(i.ph)}">${val}</textarea>` : `<input id="${id}" data-k="${i.k}" type="text" value="${val}" placeholder="${esc(i.ph)}">`}</label>`; }).join('')}
   <div class="row"><button type="button" class="btn sm ghost" id="pdEx">Load fictional example</button><button type="button" class="btn sm ghost" id="pdReset">Reset fields</button></div><p class="fine">Nothing you type is saved or sent. It is checked for identifiers before copying.</p></form>
   <div class="pd-preview"><div class="pv-bar"><h4 class="sub">Preview <span class="fine" id="pvMeta"></span></h4><div class="row"><button type="button" class="btn sm" id="pdCopy">Copy prompt</button><button type="button" class="btn sm ghost" id="pdBlank">Copy blank template</button></div></div><pre class="out pv" id="pvText" tabindex="0" aria-label="Prompt preview"></pre></div>
   <details class="why"><summary>Why this prompt works</summary><table class="anat"><tbody>${anatomy(p, o).map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table></details>
   <details class="why"><summary>Where it can go wrong</summary><ul>${p.fail.map((f) => `<li>${esc(f)}</li>`).join('')}</ul><p class="fine">Template checks were automated; these prompts have not been executed in ChatGPT, Claude or Gemini as part of release testing. Always review the model’s answer.</p></details>
   <p class="pd-next"><b>Next:</b> ${esc(p.next)} Follow-up: <a href="#prompt/${p.follow}">${p.follow} ${esc(P[p.follow].title)}</a></p>
   ${related.length ? `<p class="fine">Related: ${related.map((r) => `<a href="#prompt/${r.id}">${r.id} ${esc(r.title)}</a>`).join(' · ')}</p>` : ''}`;
  const upd = () => { const oo = currentOpts(p); $('#pvText').textContent = compose(p, oo); const miss = missingEssentials(p, valuesOf(p.id)); $('#pvMeta').textContent = `· ${PLATFORMS[oo.platform]} · ${LEVELS[oo.level]} · ${MODES[oo.mode]}${miss.length ? ` · ${miss.length} essential field${miss.length > 1 ? 's' : ''} empty` : ' · ready'}`; };
  box.querySelector('.cfgs').onchange = (e) => { const n = e.target.name; if (n === 'cfg-Platform') ST.platform = e.target.value; if (n === 'cfg-Level') ST.level = e.target.value; if (n === 'cfg-Evidence') ST.mode = e.target.value; renderDetail(false); };
  $('#pdForm').oninput = (e) => { const k = e.target.dataset.k; if (k) { v[k] = e.target.value; clearTimeout(upd.t); upd.t = setTimeout(upd, 120); } };
  $('#pdEx').onclick = () => { Object.assign(v, p.ex); renderDetail(false); toast('Fictional example loaded'); };
  $('#pdReset').onclick = () => { ST.values[p.id] = {}; renderDetail(false); };
  const fieldMap = () => Object.fromEntries(p.inputs.map((i) => [i.label, v[i.k] || '']));
  const focusFirst = () => $('#pdForm input, #pdForm textarea')?.focus();
  $('#pdCopy').onclick = () => {
    // Privacy before completeness: identifiers are checked first, whatever else is missing.
    const pre = check(fieldMap()); if (!pre.ok) return guardedCopy('', fieldMap(), '', focusFirst);
    const miss = missingEssentials(p, v);
    const go = () => guardedCopy(compose(p, currentOpts(p)), fieldMap(), `Prompt ${p.id} copied for ${PLATFORMS[ST.platform]}`, focusFirst);
    if (!miss.length) return go();
    dialog('Essential fields are empty', `<p>Without these, the prompt is a template, not your research input:</p><ul>${miss.map((m) => `<li>${esc(m)}</li>`).join('')}</ul><p class="fine">If you copy now, each gap stays marked [TO FILL: …] so it cannot be mistaken for real input.</p>`,
      [['Fill them in', focusFirst, true], ['Copy with [TO FILL] markers', go], ['Copy blank template', () => guardedCopy(compose(p, { ...currentOpts(p), blank: true }), {}, 'Blank template copied')]]);
  };
  $('#pdBlank').onclick = () => guardedCopy(compose(p, { ...currentOpts(p), blank: true }), {}, 'Blank template copied');
  upd(); drawList();
  if (focus) box.focus({ preventScroll: true });
}

/* ---------- Pathways ---------- */
function renderPathways() {
  $('#pathlist').innerHTML = GROUPS.map((g) => `<section class="pgroup"><h3 class="sub">${esc(g)}</h3><ol class="plist">${PATHWAYS.filter((p) => p.group === g).map((p) => `<li><a href="#pathway/${p.id}"><span class="pn">${String(p.n).padStart(2, '0')}</span><span class="pt">${esc(p.name)}</span><span class="pk">${esc(KINDS[p.kind])}</span><span class="ps">${esc(p.student)}</span></a></li>`).join('')}</ol></section>`).join('')
    + `<details class="excl"><summary>Other designs not covered here (ask your supervisor)</summary><ul>${EXCLUDED_ADVANCED.map((x) => `<li><b>${esc(x.name)}.</b> ${esc(x.reason)}</li>`).join('')}</ul></details>`;
}
function showPathway(id) {
  const p = PW[id]; const box = $('#pathdetail'); if (!p) { box.innerHTML = ''; return; }
  const li = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const row = (h, body) => `<div class="pd-row"><h4>${h}</h4><div>${body}</div></div>`;
  box.innerHTML = `<article class="pathway"><p class="kicker">${String(p.n).padStart(2, '0')} · ${esc(p.group)} · ${esc(KINDS[p.kind])}</p><h3>${esc(p.name)}</h3><p class="dek">${esc(p.def)}</p>
   <p class="pex"><b>Example question.</b> ${esc(p.example)}</p>
   ${row('Suitable questions', esc(p.questions))}${row('Choose it when', esc(p.choose))}${row('Avoid it when', esc(p.avoid))}${row('Question framework', esc(p.framework))}
   ${row('Essential requirements', li(p.essentials))}${row('Data', esc(p.data))}${row('Sample size', esc(p.sampleSize))}${row('Important biases', li(p.biases))}${row('Statistics', esc(p.stats))}
   ${row('Governance: ask, do not assume', li(p.governance))}${row('Reporting and appraisal', `<ul>${p.guidelines.map((g) => `<li><a href="${esc(G[g].link)}" rel="noopener" target="_blank">${esc(G[g].acr)}</a> · ${esc(GTYPES[G[g].type])}${G[g].status === 'verified' ? '' : ' · <i>verify before citing</i>'}</li>`).join('') || '<li>No specific guideline; use the closest general guidance and say so.</li>'}</ul>`)}
   ${row('Typical deliverables', li(p.deliverables))}${row('Planning assumptions', `${esc(p.student)} Illustrative effort: question ${p.effort.q} h, protocol ${p.effort.p} h, data ${p.effort.d} h, analysis ${p.effort.a} h, writing ${p.effort.x} h.`)}
   ${row('Ask your supervisor', li(p.supervisor))}${row('Common reasons for failure', li(p.failures))}
   ${p.sub ? row('Sub-pathways', `<ul>${p.sub.map((s) => `<li><b>${esc(s.name)}.</b> ${esc(s.note)}</li>`).join('')}</ul>`) : ''}
   ${row('Recommended prompts', `<ul class="chips">${p.prompts.map((id) => `<li><a class="chip" href="#prompt/${id}"><b>${id}</b> ${esc(P[id].title)}</a></li>`).join('')}</ul>`)}
   <p class="na-next"><strong>Immediate next action:</strong> ${esc(p.next)}</p>
   <div class="row"><button type="button" class="btn sm" data-plan="${p.id}">Plan this pathway</button><button type="button" class="btn sm ghost" data-r2="${p.id}">Test it in Reviewer 2</button><a class="btn sm ghost" href="#pathways">All pathways</a></div></article>`;
  box.onclick = (e) => { const a = e.target.closest('[data-plan]'), b = e.target.closest('[data-r2]');
    if (a) { S.path = a.dataset.plan; const ps = $('#pl-path'); ps.value = S.path; ps.dataset.touched = '1'; updatePlan(); location.hash = '#plan'; }
    if (b) { RV.path = b.dataset.r2; $('#rv-path').value = RV.path; RV.ticked.clear(); drawRvFeatures(); location.hash = '#write'; } };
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
  box.innerHTML = `<div class="reg-bar"><label class="srch"><span class="vh">Filter standards</span><input id="rgq" type="search" placeholder="Filter: STROBE, trials, AI, reliability…"></label>${sel('rgt', 'Type', [['', 'All types'], ...Object.entries(GTYPES)], '')}</div><div class="mx-scroll" tabindex="0" role="region" aria-label="Standards registry"><table class="reg"><thead><tr><th scope="col">Standard</th><th scope="col">Type</th><th scope="col">For</th><th scope="col">Version</th><th scope="col">Status</th></tr></thead><tbody id="rgBody"></tbody></table></div>`;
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
const TITLES = { home: 'OrthoSG Research Studio · From idea to publication', prompts: 'Prompt Studio', pathways: 'Study pathways', examples: 'Worked examples', standards: 'Standards and tools', faq: 'Questions students ask' };
CH.forEach((c, i) => { TITLES[c] = `${String(i + 1).padStart(2, '0')} ${CHN[i]}`; });
const LEGACY_VIEW = { safety: 'integrity', home: 'home' };
let first = true;
function route() {
  let h = decodeURIComponent(location.hash.slice(1)); let view = 'home'; let arg = null;
  const lp = h.match(/^p-(\d)-(\d)$/); if (lp) { const nu = LEGACY[`${lp[1]}.${lp[2]}`]; if (nu) { history.replaceState(null, '', `#prompt/${nu}`); h = `prompt/${nu}`; } }
  if (LEGACY_VIEW[h]) h = LEGACY_VIEW[h];
  if (/^prompt\/[A-W]\d$/.test(h) && P[h.split('/')[1]]) { view = 'prompts'; arg = h.split('/')[1]; }
  else if (/^prompts\/stage\/[1-8]$/.test(h)) { view = 'prompts'; ST.stage = h.split('/')[2]; $('#pstage').value = ST.stage; drawList(); }
  else if (/^pathway\/[a-z]+$/.test(h) && PW[h.split('/')[1]]) { view = 'pathways'; arg = h.split('/')[1]; }
  else if (/^ex-[a-z]+$/.test(h)) { view = 'examples'; arg = h; }
  else if (document.getElementById(h)?.classList.contains('view')) view = h;
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === view));
  $$('.rs-rail a').forEach((a) => { const t = a.getAttribute('href').slice(1); a.toggleAttribute('aria-current', t === view); if (t === view) a.setAttribute('aria-current', 'page'); });
  if (view === 'prompts') { if (arg) ST.id = arg; renderDetail(!!arg && !first); }
  if (view === 'pathways') { showPathway(arg); }
  if (view === 'examples' && arg) { const d = document.getElementById(arg); if (d) d.open = true; }
  document.title = `${view === 'prompts' && arg ? `${arg} ${P[arg].title} · Prompt Studio` : TITLES[view] || TITLES.home}${view === 'home' ? '' : ' · OrthoSG Research'}`;
  if (!first) {
    const target = (view === 'pathways' && arg) ? $('#pathdetail') : (view === 'prompts' && arg) ? $('#pdetail') : (view === 'examples' && arg) ? document.getElementById(arg) : $(`#${view} h1, #${view} h2`);
    if (target) { if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); if (arg) target.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); else window.scrollTo({ top: 0, behavior: 'auto' }); }
  }
  first = false;
}

/* ---------- boot ---------- */
function boot() {
  ST.level = defaultLevel();
  renderSetup(); renderDoors(); renderMap(); renderStagePrompts();
  renderQB(); renderNav(); renderPlanner(); renderMeeting(); renderMatrix(); renderStats(); renderReviewer(); renderReadiness(); renderChecks();
  renderScenarios(); renderPaste(); renderLog(); renderGov(); renderStudio(); renderPathways(); renderExamples(); renderStandards(); renderFaq();
  $$('.static-list').forEach((x) => x.remove());
  addEventListener('hashchange', route); route(); legacyCheck();
  document.documentElement.classList.add('ready');
}
boot();
