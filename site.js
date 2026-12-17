'use strict';
// OrthoSG shared behaviour (home and about): compact menu, local search (Ctrl+K / Cmd+K / "/"),
// the film controls, and sharing. Reads window.OSG from /site-data.js. Nothing typed is sent or stored.
(() => {
  const OSG = window.OSG || null;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v === null || v === undefined || v === false) continue; if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v); }
    for (const k of [].concat(kids)) if (k) n.append(k);
    return n;
  };

  // ---- compact navigation below 760 px ----
  const site = $('.site'), navBtn = $('.nav-toggle');
  const setNav = (open) => { site?.classList.toggle('open', open); navBtn?.setAttribute('aria-expanded', open); navBtn?.setAttribute('aria-label', open ? 'Close menu' : 'Menu'); };
  navBtn?.addEventListener('click', () => setNav(!site.classList.contains('open')));
  $$('nav a', site || undefined).forEach((a) => a.addEventListener('click', () => setNav(false)));
  site?.addEventListener('keydown', (e) => { if (e.key === 'Escape' && site.classList.contains('open')) { setNav(false); navBtn.focus(); } });

  // ---- copy and share ----
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const ta = el('textarea', { readonly: true }); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok; }
  }
  async function share(url, title, status) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const ok = await copy(url);
    if (status) { status.textContent = ok ? 'Link copied.' : `Copy this link: ${url}`; setTimeout(() => { status.textContent = ''; }, 4000); }
  }
  $$('[data-share]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    share(a.href, 'OrthoSG: orthopaedic learning, practice and evidence', $('.ab-share-status') || $('#round-status'));
  }));

  // ---- the film: landmarks, the anterior humeral line, and an optional explanation ----
  function film(root, stage) {
    if (!root || !stage) return null;
    const steps = $$('.step', root);
    const sync = () => steps.forEach((b) => {
      const on = b.dataset.step === 'lm' ? stage.classList.contains('show-lm') : b.dataset.step === 'line' ? stage.classList.contains('show') : !!(b.getAttribute('aria-controls') && !document.getElementById(b.getAttribute('aria-controls')).hidden);
      b.setAttribute('aria-pressed', on);
    });
    const api = {
      landmarks(on) { stage.classList.toggle('show-lm', on); stage.classList.toggle('focus-cap', on && root.dataset.focus === 'cap'); sync(); },
      line(on) { stage.classList.toggle('show', on); sync(); },
      why(on) { const t = document.getElementById(steps.find((b) => b.dataset.step === 'why')?.getAttribute('aria-controls') || ''); if (t) t.hidden = !on; sync(); },
    };
    steps.forEach((b) => b.addEventListener('click', () => {
      const s = b.dataset.step, on = b.getAttribute('aria-pressed') !== 'true';
      if (s === 'lm') api.landmarks(on); else if (s === 'line') api.line(on); else api.why(on);
    }));
    sync();
    return api;
  }
  window.OSGUI = { film, copy, share, el };

  // ---- search: runs entirely on this page from /site-data.js ----
  const findBtns = $$('.find');
  if (!OSG || !findBtns.length || typeof HTMLDialogElement !== 'function') { findBtns.forEach((b) => b.remove()); return; }
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $$('.find-k').forEach((k) => { k.textContent = mac ? '⌘K' : 'Ctrl K'; });

  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'");
  const items = [];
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
  const ORDER = ['Topics', 'Resources', 'Atlas', 'Finals practice', 'Literature', 'Arcade', 'Research Studio', 'About OrthoSG'];

  const lens = el('span', { 'aria-hidden': 'true' });
  lens.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const input = el('input', { type: 'text', enterkeyhint: 'go', id: 'srch-q', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'srch-list', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', placeholder: 'Search topics, pages, games and papers', 'aria-label': 'Search OrthoSG' });
  const close = el('button', { type: 'button', class: 'srch-x', text: 'Close' });
  const out = el('div', { class: 'srch-out', id: 'srch-list', role: 'listbox', 'aria-label': 'Results' });
  const live = el('p', { class: 'vh', role: 'status', 'aria-live': 'polite' });
  const dlg = el('dialog', { class: 'srch', 'aria-label': 'Search OrthoSG' }, [
    el('p', { class: 'banner', text: OSG.banner }),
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
    out.textContent = ''; links = [];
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
  const open = (from) => { if (dlg.open) return; lastXY = ''; opener = from || document.activeElement; setNav(false); input.value = ''; render(); dlg.showModal(); input.focus(); };
  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(active + 1, links.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
    else if (e.key === 'Enter' && links[active]) { e.preventDefault(); links[active].click(); }
    else if (e.key === 'Escape') { e.preventDefault(); dlg.close(); }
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
