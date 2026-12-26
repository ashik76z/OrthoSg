'use strict';
// OrthoSG search (Ctrl+K / Cmd+K / "/"), shared by every page that has a .find button.
// Runs entirely in the browser from /site-data.js, which loads on first use where the page has not already
// loaded it. Nothing typed is sent, stored or logged. The safety banner stays inside the dialog.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const findBtns = $$('.find');
  if (!findBtns.length || typeof HTMLDialogElement !== 'function') { findBtns.forEach((b) => b.remove()); return; }
  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v === null || v === undefined || v === false) continue; if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v); }
    for (const k of [].concat(kids)) if (k) n.append(k);
    return n;
  };
  const BANNER = 'Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.';
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $$('.find-k').forEach((k) => { k.textContent = mac ? '⌘K' : 'Ctrl K'; });
  document.querySelector('.osg-shell')?.classList.add('osg-search');   // section pages show the button only once search works

  // the data: already on Home and About; fetched once, on first use, everywhere else
  let dataP = null;
  const loadData = () => dataP || (dataP = window.OSG ? Promise.resolve(window.OSG) : new Promise((ok, no) => {
    const s = el('script', { src: '/site-data.js' });
    s.onload = () => (window.OSG ? ok(window.OSG) : no(new Error('no data')));
    s.onerror = () => { dataP = null; no(new Error('site-data.js did not load')); };
    document.head.append(s);
  }));

  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'");
  const items = [];
  const index = (OSG) => {
    if (items.length) return;
    const add = (group, t, h, s = '', m = '', extra = '') => items.push({ group, t, h, s, m, key: fold(`${t} ${s} ${m} ${extra}`), tk: fold(t) });
    OSG.topics.forEach((t) => add('Topics', t.title, t.href, t.steps.map((s) => s.label).join(' · '), `${t.steps.length} linked pages`, t.steps.map((s) => s.kind).join(' ')));
    OSG.resources.forEach((r) => add('Resources', r.title, r.href, r.summary, OSG.labels[r.review], `${r.intent} ${r.audience}`));
    OSG.atlas.forEach((a) => {
      add('Atlas', a.title, a.href, a.desc, 'Atlas', 'radiograph film x-ray');
      (a.sections || []).forEach((x) => { add('In Atlas pages', x.t, `${a.href}#${x.id}`, a.title, 'Section'); items[items.length - 1].parent = a.href; });
    });
    OSG.formats.forEach((f) => add('Finals practice', f.name, f.href, f.for, 'Finals', 'prompt practice exam'));
    (OSG.vivaCards || []).forEach((v) => add('Viva cards', v.title, `/viva?card=${v.slug}`, 'Reviewed fictional viva station', 'FRCS viva', `viva oral station ${v.aliases.join(' ')}`));
    (OSG.tools || []).forEach((t) => add('Calculators', t.title, t.href, t.withheld ? 'Withheld until its scoring is clinically checked' : 'Teaching calculator', t.withheld ? 'Withheld' : 'Calculator', `calculator score rule tool`));
    (OSG.drills || []).forEach((d) => add('Drills', d.title, d.href, '', 'Drill', `practice lab drill ${/pinning/i.test(d.title) ? 'pin fixation screw slipped epiphysis' : ''}`));
    OSG.viva.forEach((v) => add('Finals practice', `Spoken viva: ${v.topic}`, v.href, 'A five-minute viva prompt on this topic', 'Finals', 'viva oral'));
    OSG.games.forEach((g) => add('Practice Lab', g.name, `/games/${g.slug}.html`, g.desc, 'Game', 'game play arcade'));
    OSG.papers.forEach((p) => p.cited ? add('Literature', p.title, p.href, `${p.meta} · citation only, summary awaiting clinician approval`, 'Citation', `paper citation ${p.issue}`) : add('Literature', p.title, p.href, `${p.design} · level of evidence ${p.level}`, `Level ${p.level}`, `paper evidence ${p.issue}`));
    (OSG.lessons || []).forEach((l) => { add('Lessons', `${l.title}: lesson`, l.href, `${l.steps} steps: ${(l.kinds || []).join(', ')}`, 'Lesson', 'lesson course pathway learn'); add('Lessons', `${l.title}: tutor view`, l.tutor, 'Ten-minute tutor plan and print copy', 'Tutor', 'tutor teach print plan'); });
    OSG.research.forEach((r) => add('Research Studio', r.label, r.href, '', 'Research', 'research project study'));
    OSG.about.forEach((r) => add('About OrthoSG', r.label, r.href, '', 'About', 'about editor review checked feedback error'));
  };

  // other names people type for the same thing (terminology only): each typed word also matches its alternatives
  const SYN = Object.entries({
    scfe: ['sufe', 'slipped upper femoral', 'slipped capital femoral', 'slipped epiphysis'],
    ddh: ['hip dysplasia', 'cdh', 'developmental dysplasia', 'clicky hip'],
    perthes: ['lcpd', 'legg', 'calve'],
    clubfoot: ['ctev', 'talipes', 'club foot', 'ponseti'],
    'salter-harris': ['salter', 'physeal', 'physis', 'growth plate'],
    supracondylar: ['gartland', 'scf', 'humeral line'],
    scoliosis: ['ais', 'cobb'],
    ossification: ['critoe', 'crmtole', 'ossification centre', 'ossification center'],
    'leg length': ['lld', 'limb length'],
    'non-accidental injury': ['nai', 'safeguarding'],
    limp: ['limping', 'antalgic'],
    'genu varum': ['bow legs', 'bowlegs', 'bowed legs'],
    viva: ['oral', 'spoken'],
    sba: ['mcq', 'single best answer', 'multiple choice'],
    'x-ray': ['xray', 'radiograph', 'film', 'plain film'],
    paediatric: ['pediatric', 'paeds', 'peds', 'children'],
    orthopaedic: ['orthopedic', 'ortho'],
  });
  const alts = (t) => {
    const out = new Set([t]);
    for (const [k, vs] of SYN) {
      const all = [k, ...vs];
      if (all.some((w) => w === t || (t.length >= 3 && w.startsWith(t)))) all.forEach((w) => out.add(w));
    }
    return [...out];
  };
  // wrap the matched words in <mark>, comparing case- and accent-blind
  const hl = (text, words) => {
    const span = document.createDocumentFragment();
    if (!words.length) { span.append(text); return span; }
    const f = []; const map = [];
    [...text].forEach((ch, i) => { const c = fold(ch); for (const x of c) { f.push(x); map.push(i); } });
    const fs = f.join(''); const chars = [...text]; const on = new Array(chars.length).fill(false);
    for (const w of words) { if (w.length < 2) continue; let i = fs.indexOf(w); while (i >= 0) { for (let j = i; j < i + w.length; j++) on[map[j]] = true; i = fs.indexOf(w, i + w.length); } }
    let buf = '', cur = false;
    const flush = () => { if (!buf) return; span.append(cur ? el('mark', { text: buf }) : buf); buf = ''; };
    chars.forEach((ch, i) => { if (on[i] !== cur) { flush(); cur = on[i]; } buf += ch; });
    flush();
    return span;
  };
  const ORDER = ['Topics', 'Lessons', 'Resources', 'Atlas', 'In Atlas pages', 'Viva cards', 'Calculators', 'Drills', 'Finals practice', 'Literature', 'Practice Lab', 'Research Studio', 'About OrthoSG'];

  const lens = el('span', { 'aria-hidden': 'true' });
  lens.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const input = el('input', { type: 'text', enterkeyhint: 'go', id: 'srch-q', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'srch-list', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', placeholder: 'Search topics, vivas, tools and papers', 'aria-label': 'Search OrthoSG' });
  const close = el('button', { type: 'button', class: 'srch-x', text: 'Close' });
  const out = el('div', { class: 'srch-out', id: 'srch-list', role: 'listbox', 'aria-label': 'Results' });
  const live = el('p', { class: 'srch-vh', role: 'status', 'aria-live': 'polite' });
  const dlg = el('dialog', { class: 'srch', 'aria-label': 'Search OrthoSG' }, [
    el('p', { class: 'srch-banner', text: BANNER }),
    el('div', { class: 'srch-bar' }, [lens, input, close]),
    out, live,
    el('p', { class: 'srch-foot', text: 'Searches OrthoSG on this device. Nothing you type is sent or saved. Use ↑ ↓ and Enter, or Esc to close.' }),
  ]);
  document.body.append(dlg);

  let active = -1, links = [], lastXY = '';   // lastXY: ignore the mousemove browsers fire when results move under a still pointer
  const setActive = (i) => {
    links.forEach((a, j) => a.setAttribute('aria-selected', j === i));
    active = i;
    if (i >= 0 && links[i]) { input.setAttribute('aria-activedescendant', links[i].id); links[i].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };
  const render = () => {
    out.textContent = ''; links = [];
    if (!items.length) { out.append(el('p', { class: 'srch-none', text: dataP ? 'Loading the index…' : 'Search is unavailable just now. Use the menu instead.' })); setActive(-1); return; }
    const q = fold(input.value.trim());
    const terms = q.split(/\s+/).filter(Boolean);
    const marks = [...new Set(terms.flatMap(alts))];
    let hits;
    if (!terms.length) hits = items.filter((x) => x.group === 'Topics' || x.group === 'Resources');
    else {
      hits = items.map((x) => {
        let s = 0;
        for (const t of terms) {
          const as = alts(t), hit = as.find((a) => x.key.includes(a));
          if (!hit) return null;
          s += as.some((a) => x.tk.startsWith(a)) ? 6 : as.some((a) => x.tk.includes(a)) ? 3 : 1;
          if (hit !== t) s -= 0.5;   // an exact word beats a synonym
        }
        if (x.group === 'In Atlas pages') s -= 1;   // a whole page before one of its sections
        return { ...x, s2: s };
      }).filter(Boolean).filter((x) => x.group !== 'In Atlas pages' || terms.some((t) => alts(t).some((a) => x.tk.includes(a))))
        .sort((a, b) => b.s2 - a.s2).slice(0, 40);
      // a section whose page is also a result is shown under that page, not on its own
      const pageHits = new Map(hits.filter((x) => x.group === 'Atlas').map((x) => [x.h, x]));
      hits = hits.filter((x) => { const p = x.parent && pageHits.get(x.parent); if (!p) return true; (p.kids = p.kids || []).push(x); return false; });
    }
    if (!hits.length) { const none = el('p', { class: 'srch-none', text: 'Nothing matches. Try a region (elbow, hip) or a condition (DDH, Perthes), or browse: ' }); [['Atlas', '/atlas'], ['Topics', '/atlas#pathways'], ['Vivas', '/viva'], ['Calculators', '/tools']].forEach(([t, h], i) => { if (i) none.append(' · '); none.append(el('a', { href: h, text: t })); }); out.append(none); live.textContent = 'No results'; setActive(-1); return; }
    const extra = terms.flatMap((t) => alts(t).filter((a) => a !== t));
    if (extra.length && hits.some((h) => !terms.every((t) => h.key.includes(t)))) out.append(el('p', { class: 'srch-also', text: `Also matching other names: ${[...new Set(extra)].slice(0, 4).join(', ')}` }));
    const byG = ORDER.map((g) => [g, hits.filter((h) => h.group === g)]).filter(([, v]) => v.length);
    if (terms.length) byG.sort((a, b) => b[1][0].s2 - a[1][0].s2);   // the group holding the best match comes first
    let n = 0;
    for (const [g, v] of byG) {
      const gid = `srch-g-${n}`;
      out.append(el('p', { class: 'srch-g', id: gid, text: terms.length ? g : g === 'Topics' ? 'Follow a topic' : 'Start with a resource' }));
      const ul = el('ul', { role: 'group', 'aria-labelledby': gid });
      for (const h of v) {
        const a = el('a', { href: h.h, role: 'option', id: `srch-o-${n++}`, tabindex: '-1' }, [el('span', { class: 'srch-t' }, hl(h.t, marks)), el('span', { class: 'srch-m', text: h.m }), h.s ? el('span', { class: 'srch-s' }, hl(h.s, marks)) : null]);
        if (/^https?:/.test(h.h)) a.rel = 'noopener noreferrer';
        a.addEventListener('mousemove', (e) => { const k = `${e.clientX},${e.clientY}`; if (k === lastXY) return; lastXY = k; setActive(links.indexOf(a)); });
        ul.append(el('li', { role: 'presentation' }, a)); links.push(a);
        for (const k of h.kids || []) {
          const ka = el('a', { href: k.h, role: 'option', id: `srch-o-${n++}`, tabindex: '-1', class: 'srch-kid' }, [el('span', { class: 'srch-t' }, hl(k.t, marks)), el('span', { class: 'srch-m', text: 'Section' })]);
          ka.addEventListener('mousemove', (e) => { const kk = `${e.clientX},${e.clientY}`; if (kk === lastXY) return; lastXY = kk; setActive(links.indexOf(ka)); });
          ul.append(el('li', { role: 'presentation' }, ka)); links.push(ka);
        }
      }
      out.append(ul);
    }
    live.textContent = terms.length ? `${links.length} result${links.length === 1 ? '' : 's'}` : '';
    setActive(terms.length ? 0 : -1);
  };
  let opener = null;
  const open = (from) => {
    if (dlg.open) return;
    lastXY = ''; opener = from || document.activeElement;
    document.dispatchEvent(new CustomEvent('osg:search-open'));   // menus close themselves
    input.value = ''; render(); dlg.showModal(); input.focus();
    loadData().then((OSG) => { index(OSG); if (dlg.open) render(); }, () => { dataP = null; if (dlg.open) render(); });
  };
  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(active + 1, links.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
    else if (e.key === 'Enter' && links[active]) { e.preventDefault(); links[active].click(); }
    else if (e.key === 'Escape') { e.preventDefault(); dlg.close(); }
  });
  // keys typed in the dialog stay in the dialog, so a game's own shortcuts (space, f, 1-3, arrows) never fire behind it
  dlg.addEventListener('keydown', (e) => {
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); dlg.close(); }
    e.stopPropagation();
  });
  out.addEventListener('click', (e) => { if (e.target.closest('a')) dlg.close(); });
  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { input.value = ''; opener?.focus?.(); });
  findBtns.forEach((b) => b.addEventListener('click', () => open(b)));
  addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); dlg.open ? dlg.close() : open(); }
    else if (e.key === '/' && !typing && !dlg.open) { e.preventDefault(); open(); }
  });
})();
