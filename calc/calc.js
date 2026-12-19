'use strict';
// /tools teaching calculators: reads ticks, shows the rule's output. Nothing is stored or sent.
(() => {
  const C = window.OSG_CALC;
  if (!C) return;
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const put = (out, ...nodes) => out.replaceChildren(...nodes);

  // sources: one list per calculator, from rules.js so the page and the code cite the same records
  document.querySelectorAll('.c-src').forEach((ol) => {
    ol.dataset.src.split(' ').forEach((k) => {
      const s = C.SOURCES[k]; if (!s) return;
      const li = el('li', s.cite + ' ');
      const a = el('a', `PMID ${s.pmid}`); a.href = `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/`; a.rel = 'noopener'; li.append(a);
      if (s.doi) { li.append(' · '); const d = el('a', `doi:${s.doi}`); d.href = `https://doi.org/${s.doi}`; d.rel = 'noopener'; li.append(d); }
      ol.append(li);
    });
  });

  const read = (form) => {
    const v = {};
    form.querySelectorAll('input').forEach((i) => {
      if (i.type === 'checkbox') v[i.name] = i.checked;
      else if (i.type === 'radio' && i.checked) v[i.name] = i.value;
    });
    return v;
  };

  const show = {
    kocher(v, out) {
      const r = C.kocher(v);
      const lines = [el('p', `${r.count} of 4 Kocher predictors present. Predicted probability of septic arthritis in Kocher\u2019s 1999 cohort: ${r.probability}.`, 'c-big')];
      lines.push(el('p', r.cairdProbability
        ? `With C-reactive protein counted, ${r.cairdCount} of Caird\u2019s 5 factors: ${r.cairdProbability} in Caird\u2019s 2006 cohort.`
        : `With C-reactive protein counted, ${r.cairdCount} of Caird\u2019s 5 factors. Caird\u2019s abstract gives no figure below three.`));
      put(out, ...lines);
    },
    ottawaAnkle(v, out) {
      const r = C.ottawaAnkle(v);
      put(out,
        el('p', r.ankleSeries ? 'Ankle series: the rule is positive.' : 'Ankle series: the rule is negative.', 'c-big'),
        el('p', r.footSeries ? 'Foot series: the rule is positive.' : 'Foot series: the rule is negative.', 'c-big'));
      document.querySelectorAll('#ottawa-ankle .c-pt').forEach((g) => {
        const box = document.querySelector(`#ottawa-ankle input[data-pt="${g.dataset.pt}"]`);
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
  };

  document.querySelectorAll('.c-form').forEach((form) => {
    const out = document.getElementById(form.getAttribute('aria-describedby'));
    const run = () => show[form.dataset.calc](read(form), out);
    form.addEventListener('change', run);
    form.addEventListener('submit', (e) => e.preventDefault());
    run();
  });
})();
