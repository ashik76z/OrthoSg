'use strict';
// /tools teaching calculators: reads ticks, shows the rule's output, and runs practice cases.
// Nothing is stored or sent: practice tallies live in memory, and a set-up can be shared only through the URL hash.
(() => {
  const C = window.OSG_CALC;
  if (!C) return;
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const put = (out, ...nodes) => out.replaceChildren(...nodes);
  const tidy = (s) => s.replace(/\s+/g, ' ').trim();
  const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const smooth = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

  // sources: one list per calculator, from rules.js so the page and the code cite the same records
  document.querySelectorAll('.c-src').forEach((ol) => {
    ol.dataset.src.split(' ').forEach((k) => {
      const s = C.SOURCES[k]; if (!s) return;
      const li = el('li', s.cite + ' ');
      const links = [];
      if (s.pmid) { const a = el('a', `PMID ${s.pmid}`); a.href = `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/`; a.rel = 'noopener'; links.push(a); }
      if (s.doi) { const d = el('a', `doi:${s.doi}`); d.href = `https://doi.org/${s.doi}`; d.rel = 'noopener'; links.push(d); }
      links.forEach((a, n) => { if (n) li.append(' \u00b7 '); li.append(a); });
      ol.append(li);
    });
  });

  const inputsOf = (form) => [...form.querySelectorAll('input')];
  const read = (form) => {
    const v = {};
    inputsOf(form).forEach((i) => {
      if (i.type === 'checkbox') v[i.name] = i.checked;
      else if (i.type === 'radio' && i.checked) v[i.name] = i.value;
      else if (i.type === 'range') v[i.name] = parseInt(i.value, 10);
    });
    return v;
  };

  const SUP = '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079';
  // label text as printed on the page, without the points badge, the control or any added marker
  const labelText = (input) => {
    const lab = input.closest('label'); if (!lab) return input.name;
    const c = lab.cloneNode(true);
    c.querySelectorAll('input, .c-pts, .c-why').forEach((n) => n.remove());
    c.querySelectorAll('sup').forEach((n) => { n.textContent = n.textContent.replace(/\d/g, (d) => SUP[d]); });
    return tidy(c.textContent);
  };
  // a slider's label with a given value in place of its live readout
  const rangeText = (input, value) => {
    const c = input.closest('label').cloneNode(true);
    c.querySelectorAll('input, .c-why').forEach((n) => n.remove());
    const o = c.querySelector('output'); if (o) o.textContent = String(value);
    return tidy(c.textContent);
  };
  const named = (form, name) => inputsOf(form).find((i) => i.name === name);

  const show = {
    kocher(v, out) {
      const r = C.kocher(v);
      const lines = [el('p', `${r.count} of 4 Kocher predictors present. Predicted probability of septic arthritis in Kocher\u2019s 1999 cohort: ${r.probability}.`, 'c-big')];
      lines.push(el('p', r.cairdProbability
        ? `With C-reactive protein counted, ${r.cairdCount} of Caird\u2019s 5 factors: ${r.cairdProbability} in Caird\u2019s 2006 cohort.`
        : `With C-reactive protein counted, ${r.cairdCount} of Caird\u2019s 5 factors. Caird\u2019s abstract gives no figure below three.`));
      put(out, ...lines);
    },
    ottawaAnkle(v, out, form) {
      const r = C.ottawaAnkle(v), why = C.ottawaAnkleReasons(v);
      const reason = (keys) => {
        const [zone, ...rest] = keys.map((k) => lowerFirst(labelText(named(form, k))));
        return ` Pain in the ${zone}, with: ${rest.join('; ')}.`;
      };
      put(out,
        el('p', r.ankleSeries ? `Ankle series: the rule is positive.${reason(why.ankle)}` : 'Ankle series: the rule is negative.', 'c-big'),
        el('p', r.footSeries ? `Foot series: the rule is positive.${reason(why.foot)}` : 'Foot series: the rule is negative.', 'c-big'));
      form.closest('.c-calc').querySelectorAll('.c-pt').forEach((g) => {
        const box = form.querySelector(`input[data-pt="${g.dataset.pt}"]`);
        g.classList.toggle('on', !!box?.checked);
      });
    },
    ottawaKnee(v, out) {
      const r = C.ottawaKnee(v);
      put(out, el('p', r.radiography ? `The rule is positive: ${r.found.join('; ')}.` : 'The rule is negative: none of the five findings is present.', 'c-big'));
    },
    mess(v, out) {
      const r = C.mess(v);
      if (!r.complete) { put(out, el('p', 'Choose one option in each of the four components to see the score.')); return; }
      put(out,
        el('p', `MESS ${r.score} (energy ${r.parts.energy}, ischaemia ${r.parts.ischaemia}, shock ${r.parts.shock}, age ${r.parts.age}).`, 'c-big'),
        el('p', r.atOrAboveJohansenThreshold
          ? 'This is at or above the threshold of 7 used in Johansen\u2019s series. Read the LEAP finding below before drawing anything from it.'
          : 'This is below the threshold of 7 used in Johansen\u2019s series.'));
    },
    scfe(v, out) {
      const r = C.southwick({ affected: v.affected, reference: v.reference, bilateral: v.bilateral });
      const l = C.loder({ canBearWeight: v.canBearWeight === 'yes' ? true : v.canBearWeight === 'no' ? false : undefined });
      document.getElementById('v-affected').textContent = v.affected;
      document.getElementById('v-reference').textContent = v.reference;
      const ref = document.querySelector('#scfe input[name="reference"]'); ref.disabled = !!v.bilateral;
      document.getElementById('scfe-epi').setAttribute('transform', `rotate(${-v.affected} 110 60)`);
      document.getElementById('scfe-lbl').textContent = `${v.affected}\u00b0`;
      const lines = [];
      if (!r.valid) lines.push(el('p', 'Set both angles to see the slip angle.'));
      else if (r.grade === null) lines.push(el('p', `Slip angle ${r.difference}\u00b0: the slipped hip measures less than the reference. Recheck the measurement.`, 'c-big'));
      else lines.push(el('p', `Slip angle ${r.difference}\u00b0 (${v.affected}\u00b0 minus ${r.reference}\u00b0): ${r.grade} by Southwick\u2019s grading.`, 'c-big'));
      lines.push(el('p', l.stability
        ? `Loder: ${l.stability}. In Loder\u2019s 1993 series, osteonecrosis developed in ${l.osteonecrosis}.`
        : 'Choose a weight-bearing option to see Loder\u2019s stability.'));
      put(out, ...lines);
    },
    paley(v, out) {
      document.getElementById('v-age').textContent = v.ageYears;
      document.getElementById('v-months').textContent = v.ageMonths;
      document.getElementById('v-lld').textContent = v.lldMm;
      if (!v.sex) { put(out, el('p', 'Choose boy or girl to see the multiplier.')); return; }
      const r = C.paleyCongenital({ sex: v.sex, ageYears: v.ageYears, ageMonths: v.ageMonths, lldMm: v.lldMm });
      if (!r.valid) { put(out, el('p', 'Set the age and discrepancy to see the prediction.')); return; }
      const age = `${v.ageYears} years ${v.ageMonths} months`;
      if (r.multiplier === null) {
        put(out, el('p', r.reason === 'beyond table'
          ? `The table used here ends at ${v.sex === 'girls' ? '14' : '17'} years 0 months for ${v.sex}, so it gives no multiplier at ${age}.`
          : `The source table gives no usable value at ${age}. Try a neighbouring month.`, 'c-big'));
        return;
      }
      put(out,
        el('p', `Predicted discrepancy at maturity: ${r.predictedMm} mm (${v.lldMm} mm \u00d7 ${r.multiplier.toFixed(2)}, the multiplier at ${age}).`, 'c-big'),
        el('p', 'Multiplier not yet checked against Paley\u2019s 2000 table.'));
    },
    pirani(v, out) {
      const r = C.pirani(v);
      if (!r.complete) { put(out, el('p', 'Score all six signs to see the total.')); return; }
      put(out, el('p', `Pirani total ${r.total} of 6 (hindfoot ${r.hindfoot} of 3, midfoot ${r.midfoot} of 3).`, 'c-big'));
    },
  };

  // ---- set-up in the URL hash: only names and values of the page's own controls are read back ----
  const pairsOf = (form) => inputsOf(form).flatMap((i) => {
    if (i.type === 'checkbox') return i.checked ? [[i.name, '1']] : [];
    if (i.type === 'radio') return i.checked ? [[i.name, i.value]] : [];
    if (i.type === 'range') return i.value !== i.defaultValue ? [[i.name, i.value]] : [];
    return [];
  });
  const applyPairs = (form, pairs) => {
    form.reset();
    for (const [k, v] of pairs) {
      for (const i of inputsOf(form).filter((x) => x.name === k)) {
        if (i.type === 'checkbox') i.checked = v === '1';
        else if (i.type === 'radio') { if (i.value === v) i.checked = true; }
        else if (i.type === 'range') {
          const n = Number(v);
          if (Number.isInteger(n) && n >= Number(i.min) && n <= Number(i.max)) i.value = String(n);
        }
      }
    }
  };
  const caseToPairs = (inputs) => Object.entries(inputs).flatMap(([k, v]) => (v === true ? [[k, '1']] : v === false ? [] : [[k, String(v)]]));
  const setHash = (h) => { try { history.replaceState(null, '', h); } catch (e) { /* some browsers limit how often this may run */ } };

  // ---- the case as findings, built from the page's own fieldset legends and labels ----
  function vignette(form, inputs) {
    const list = el('ul', '', 'c-vig');
    form.querySelectorAll('fieldset').forEach((fs) => {
      const present = [], absent = [], other = [];
      const mixed = !!fs.querySelector('input[type=range]');
      fs.querySelectorAll('input').forEach((i) => {
        if (!(i.name in inputs)) return;
        const v = inputs[i.name];
        if (i.type === 'checkbox') (v ? present : absent).push(labelText(i));
        else if (i.type === 'radio') { if (String(v) === i.value) other.push(labelText(i)); }
        else if (i.type === 'range') other.push(rangeText(i, v));
      });
      const parts = [...other];
      if (present.length) parts.push(`Present: ${present.join('; ')}`);
      if (absent.length && !mixed) parts.push(`Absent: ${absent.join('; ')}`);
      if (!parts.length) return;
      const li = el('li');
      li.append(el('span', tidy(fs.querySelector('legend').textContent), 'c-vl'), parts.join('. ') + '.');
      list.append(li);
    });
    return list;
  }

  function clearMarks(section) {
    section.querySelectorAll('.c-drove').forEach((n) => n.classList.remove('c-drove'));
    section.querySelectorAll('.c-why').forEach((n) => n.remove());
  }
  function markDrivers(form, names) {
    for (const name of names) {
      const all = inputsOf(form).filter((i) => i.name === name);
      const hit = all.find((i) => i.type === 'radio' && i.checked) || all.find((i) => i.type !== 'radio');
      const lab = hit && hit.closest('label');
      if (!lab) continue;
      lab.classList.add('c-drove');
      const mark = el('span', 'key finding', 'c-why');
      const slider = lab.querySelector('input[type=range]');
      if (slider) slider.before(mark); else lab.append(mark);
    }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* fall through to the selection fallback */ }
    const buf = el('pre', text, 'c-copybuf');
    document.body.append(buf);
    const sel = window.getSelection(), range = document.createRange();
    range.selectNodeContents(buf); sel.removeAllRanges(); sel.addRange(range);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    sel.removeAllRanges(); buf.remove();
    return ok;
  }

  const calcs = new Map();
  document.querySelectorAll('.c-form').forEach((form) => {
    const section = form.closest('.c-calc');
    const id = section.id;
    const out = document.getElementById(form.getAttribute('aria-describedby'));
    const kind = form.dataset.calc;
    const title = tidy(section.querySelector('h2').textContent);
    const short = tidy(document.querySelector(`.c-tabs a[href="#${id}"]`)?.textContent || title);
    const run = () => show[kind](read(form), out, form);
    const ctx = { id, form, out, section, kind, run, right: 0, done: 0, current: null, answered: false };
    calcs.set(id, ctx);

    // toolbar: practise, reset, copy
    const btn = (text, cls) => { const b = el('button', text, cls); b.type = 'button'; return b; };
    const tools = el('div', '', 'c-tools');
    tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', `${short}: practice and sharing`);
    const bPractise = btn('Practise a case', 'c-btn c-btn-main');
    const bReset = btn('Reset', 'c-btn');
    const bCopy = btn('Copy result', 'c-btn');
    const status = el('span', '', 'c-status'); status.setAttribute('role', 'status');
    tools.append(bPractise, bReset, bCopy, status);

    // practice panel: the case, the question and its options, feedback, next
    const panel = el('div', '', 'c-practice'); panel.hidden = true;
    const head = el('h3', 'Practice case', 'c-ph'); head.tabIndex = -1;
    const tally = el('p', '', 'c-tally');
    const vig = el('div');
    const qid = `q-${id}`;
    const q = el('p', '', 'c-question'); q.id = qid;
    const hint = el('p', 'Pick an answer. The form below fills in with this case once you have answered.', 'c-note');
    const opts = el('div', '', 'c-options'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-labelledby', qid);
    const fb = el('p', '', 'c-feedback'); fb.setAttribute('aria-live', 'polite');
    const acts = el('div', '', 'c-tools');
    const bNext = btn('Next case', 'c-btn c-btn-main');
    const bEnd = btn('End practice', 'c-btn');
    acts.append(bNext, bEnd);
    panel.append(head, tally, vig, q, hint, opts, fb, acts);
    (form.closest('.c-split') || form).before(tools, panel);

    const say = (text) => { status.textContent = ''; setTimeout(() => { status.textContent = text; }, 50); };
    const showTally = () => { tally.textContent = ctx.done ? `${ctx.right} of ${ctx.done} correct this session` : 'No cases answered yet this session'; };

    function openCase() {
      const c = C.practiceCase(kind, Math.floor(Math.random() * 4294967296));
      ctx.current = c; ctx.answered = false;
      clearMarks(section);
      form.reset(); run();
      out.hidden = true;
      form.inert = true; section.classList.add('c-practising');
      panel.hidden = false; bCopy.disabled = true; bNext.hidden = true; hint.hidden = false;
      fb.textContent = '';
      vig.replaceChildren(vignette(form, c.inputs));
      q.textContent = c.question;
      opts.replaceChildren(...c.options.map((text, k) => {
        const b = btn('', 'c-opt');
        b.append(el('span', text));
        b.addEventListener('click', () => answer(k));
        return b;
      }));
      showTally();
      head.focus({ preventScroll: true });
      head.scrollIntoView({ block: 'nearest', behavior: smooth() });
    }
    function answer(k) {
      const c = ctx.current;
      if (!c || ctx.answered) return;
      ctx.answered = true; ctx.done += 1;
      const right = k === c.answerIndex;
      if (right) ctx.right += 1;
      [...opts.children].forEach((b, n) => {
        b.disabled = true;
        if (n === c.answerIndex) { b.classList.add('is-answer'); b.append(el('span', 'correct answer', 'c-tag')); }
        if (n === k && !right) { b.classList.add('is-wrong'); b.append(el('span', 'your answer', 'c-tag')); }
      });
      applyPairs(form, caseToPairs(c.inputs));
      form.inert = false; section.classList.remove('c-practising');
      out.hidden = false; run();
      markDrivers(form, c.drivers);
      hint.hidden = true;
      fb.textContent = `${right ? 'Correct.' : 'Not this time.'} The rule gives: ${c.options[c.answerIndex]}. The case is now filled in below${c.drivers.length ? ', with the findings that decided it marked' : ''}.`;
      showTally();
      bCopy.disabled = false; bNext.hidden = false;
      bNext.focus();
    }
    function endPractice(focusBack) {
      ctx.current = null; ctx.answered = false;
      panel.hidden = true; form.inert = false; section.classList.remove('c-practising');
      out.hidden = false; bCopy.disabled = false;
      clearMarks(section); run();
      if (focusBack) bPractise.focus();
    }

    bPractise.addEventListener('click', openCase);
    bNext.addEventListener('click', openCase);
    bEnd.addEventListener('click', () => endPractice(true));
    bReset.addEventListener('click', () => {
      if (ctx.current) endPractice(false);
      clearMarks(section); form.reset(); run();
      setHash(C.encodeHash(id, []));
      say('Reset');
    });
    bCopy.addEventListener('click', async () => {
      const lines = [title, ...[...out.querySelectorAll('p')].map((p) => tidy(p.textContent)), 'Teaching use only'];
      if (await copyText(lines.join('\n'))) { say('Copied'); return; }
      const sel = window.getSelection(), range = document.createRange();
      range.selectNodeContents(out); sel.removeAllRanges(); sel.addRange(range);
      say('Could not copy automatically. The result is selected: copy it with your keyboard.');
    });

    form.addEventListener('input', run);
    form.addEventListener('change', () => {
      run();
      if (ctx.current && ctx.answered) clearMarks(section);
      if (!ctx.current) setHash(C.encodeHash(id, pairsOf(form)));
    });
    form.addEventListener('submit', (e) => e.preventDefault());
    showTally();
    run();
  });

  // restore a shared set-up, on load and when a pasted link changes the hash
  function restore() {
    const h = C.parseHash(location.hash);
    const ctx = h && calcs.get(h.id);
    if (!ctx || !h.params.length || ctx.current) return;
    applyPairs(ctx.form, h.params);
    ctx.run();
    ctx.section.scrollIntoView({ block: 'start' });
  }
  restore();
  window.addEventListener('hashchange', restore);
})();
