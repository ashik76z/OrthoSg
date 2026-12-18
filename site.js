'use strict';
// OrthoSG home and about behaviour: compact menu, the film controls, and sharing.
// Search (Ctrl+K / Cmd+K / "/") is in /search.js, shared with every section page.
(() => {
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

  // search lives in /search.js (shared with every section page); close this menu when it opens
  document.addEventListener('osg:search-open', () => setNav(false));
})();
