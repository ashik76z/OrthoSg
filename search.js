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
    OSG.topics.forEach((t) => add('Topics', t.title, t.steps[0].href, t.steps.map((s) => s.label).join(' · '), `${t.steps.length} linked pages`, t.steps.map((s) => s.kind).join(' ')));
    OSG.resources.forEach((r) => add('Resources', r.title, r.href, r.summary, OSG.labels[r.review], `${r.intent} ${r.audience}`));
    OSG.atlas.forEach((a) => add('Atlas', a.title, a.href, a.desc, 'Atlas', 'radiograph film x-ray'));
    OSG.formats.forEach((f) => add('Finals practice', f.name, f.href, f.for, 'Finals', 'prompt practice exam'));
    OSG.viva.forEach((v) => add('Finals practice', `Spoken viva: ${v.topic}`, v.href, 'A five-minute viva prompt on this topic', 'Finals', 'viva oral'));
    OSG.games.forEach((g) => add('Arcade', g.name, `/games/${g.slug}.html`, g.desc, 'Game', 'game play arcade'));
    OSG.papers.forEach((p) => add('Literature', p.title, p.href, `${p.design} · level of evidence ${p.level}`, `Level ${p.level}`, `paper evidence ${p.issue}`));
    OSG.research.forEach((r) => add('Research Studio', r.label, r.href, '', 'Research', 'research project study'));
    OSG.about.forEach((r) => add('About OrthoSG', r.label, r.href, '', 'About', 'about editor review checked feedback error'));
  };
  const ORDER = ['Topics', 'Resources', 'Atlas', 'Finals practice', 'Literature', 'Arcade', 'Research Studio', 'About OrthoSG'];

  const lens = el('span', { 'aria-hidden': 'true' });
  lens.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const input = el('input', { type: 'text', enterkeyhint: 'go', id: 'srch-q', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'srch-list', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', placeholder: 'Search topics, pages, games and papers', 'aria-label': 'Search OrthoSG' });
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
    let hits;
    if (!terms.length) hits = items.filter((x) => x.group === 'Topics' || x.group === 'Resources');
    else {
      hits = items.map((x) => {
        let s = 0;
        for (const t of terms) { if (!x.key.includes(t)) return null; s += x.tk.startsWith(t) ? 6 : x.tk.includes(t) ? 3 : 1; }
        return { ...x, s2: s };
      }).filter(Boolean).sort((a, b) => b.s2 - a.s2).slice(0, 40);
    }
    if (!hits.length) { out.append(el('p', { class: 'srch-none', text: 'Nothing matches yet. Try a region (elbow, hip), a condition (DDH, Perthes) or a format (viva, SBA).' })); live.textContent = 'No results'; setActive(-1); return; }
    const byG = ORDER.map((g) => [g, hits.filter((h) => h.group === g)]).filter(([, v]) => v.length);
    if (terms.length) byG.sort((a, b) => b[1][0].s2 - a[1][0].s2);   // the group holding the best match comes first
    let n = 0;
    for (const [g, v] of byG) {
      const gid = `srch-g-${n}`;
      out.append(el('p', { class: 'srch-g', id: gid, text: terms.length ? g : g === 'Topics' ? 'Follow a topic' : 'Start with a resource' }));
      const ul = el('ul', { role: 'group', 'aria-labelledby': gid });
      for (const h of v) {
        const a = el('a', { href: h.h, role: 'option', id: `srch-o-${n++}`, tabindex: '-1' }, [el('span', { class: 'srch-t', text: h.t }), el('span', { class: 'srch-m', text: h.m }), h.s ? el('span', { class: 'srch-s', text: h.s }) : null]);
        if (/^https?:/.test(h.h)) a.rel = 'noopener noreferrer';
        a.addEventListener('mousemove', (e) => { const k = `${e.clientX},${e.clientY}`; if (k === lastXY) return; lastXY = k; setActive(links.indexOf(a)); });
        ul.append(el('li', { role: 'presentation' }, a)); links.push(a);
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
