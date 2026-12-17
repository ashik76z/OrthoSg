'use strict';
// OrthoSG About page motion: opening reveal, chapter reveals, principles highlight, cover drift, index previews.
// Progressive: without JavaScript, or with "reduce motion" set, every element is shown in place and nothing moves.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;
  if (!reduce) document.documentElement.classList.add('motion');
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add('ab-ready')));

  // chapter reveals (staggered within each group)
  const groups = [
    '.ab-ch .ab-head', '.ab-why .ab-big', '.ab-pairs > div', '.ab-people .ab-body > p',
    '.ab-index-head', '.ab-res > li', '.ab-key > li', '.ab-rules > section',
    '.ab-log > li', '.ab-try', '.ab-invite h2', '.ab-routes > li', '.ab-micro'
  ];
  const items = [];
  groups.forEach((sel) => document.querySelectorAll(sel).forEach((el, i) => {
    el.style.setProperty('--i', String(Math.min(i, 6)));
    items.push(el);
  }));
  if (!reduce && 'IntersectionObserver' in window) {
    items.forEach((el) => el.classList.add('rv'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => io.observe(el));
    addEventListener('beforeprint', () => items.forEach((el) => el.classList.add('in')));
  }

  // principles: light the one nearest the middle of the screen
  const tenets = [...document.querySelectorAll('.ab-tenets > li')];
  const list = document.querySelector('.ab-tenets');
  // cover drift
  const cover = document.querySelector('.ab-cover');
  const open = document.querySelector('.ab-open');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const vh = innerHeight;
    if (list && tenets.length) {
      const r = list.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        let best = null, bestD = Infinity;
        tenets.forEach((li) => { const b = li.getBoundingClientRect(); const d = Math.abs(b.top + b.height / 2 - vh / 2); if (d < bestD) { bestD = d; best = li; } });
        list.classList.add('has-lit');
        tenets.forEach((li) => li.classList.toggle('is-lit', li === best));
      }
    }
    if (!reduce && cover && open) {
      const y = Math.min(Math.max(scrollY, 0), open.offsetHeight);
      cover.style.setProperty('--py', `${(y * 0.18).toFixed(1)}px`);
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // resource index: preview follows the pointer, offset so it never covers the text being pointed at (fine pointers only)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.ab-res > li').forEach((li) => {
      li.addEventListener('pointermove', (e) => {
        const b = li.getBoundingClientRect();
        li.style.setProperty('--py', `${Math.round(e.clientY - b.top)}px`);
        li.style.setProperty('--px', `${Math.round(Math.min(e.clientX - b.left + 28, b.width - 260))}px`);
      });
    });
  }
})();

// ---- second pass (Dec 2026): chapter rail, the "try it" film, the review explorer ----
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const header = $('.site');
  const setHdr = () => { const h = header ? header.offsetHeight : 0; document.documentElement.style.setProperty('--hdr', `${h}px`); document.documentElement.style.scrollPaddingTop = `${h + 64}px`; };
  setHdr(); addEventListener('resize', setHdr, { passive: true });

  // chapter rail: shown after the opening, marks the chapter in view
  const rail = $('.ab-rail'), open = $('.ab-open');
  if (rail && open && 'IntersectionObserver' in window) {
    rail.hidden = false;
    const links = $$('a', rail);
    const secs = links.map((a) => document.getElementById(a.getAttribute('href').slice(1))?.closest('section')).filter(Boolean);
    const mark = () => {
      const y = innerHeight * 0.35; let cur = 0;
      secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= y) cur = i; });
      links.forEach((a, i) => { if (i === cur) { a.setAttribute('aria-current', 'true'); } else a.removeAttribute('aria-current'); });
      const on = links[cur]; if (on && rail.classList.contains('on')) { const ol = on.closest('ol'); const l = on.getBoundingClientRect().left - ol.getBoundingClientRect().left + ol.scrollLeft - 8; if (l < ol.scrollLeft || l + on.offsetWidth > ol.scrollLeft + ol.clientWidth) ol.scrollTo({ left: l }); }
    };
    new IntersectionObserver(([e]) => { rail.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0); mark(); }, { threshold: 0 }).observe(open);
    let t = false; addEventListener('scroll', () => { if (!t) { t = true; requestAnimationFrame(() => { t = false; mark(); }); } }, { passive: true });
    mark();
  }

  // 02.1: find the capitellum, draw the line, read why
  const tryEl = $('#try'), why = $('#try-why');
  if (tryEl && window.OSGUI) {
    tryEl.dataset.focus = 'cap';
    if (why) why.hidden = true;
    window.OSGUI.film(tryEl, $('#try-stage'));
  }

  // 06: one resource at a time (WAI-ARIA tabs); without JavaScript every resource is listed
  const box = $('.ab-status');
  if (box) {
    const arts = $$(':scope > article', box), panels = [];
    const bar = document.createElement('div');
    bar.className = 'ab-tabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Choose a resource');
    const tabs = arts.map((art, i) => {
      const name = $('h3', art).textContent.trim();
      const id = `rv-${i}`;
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.id = `${id}-tab`; b.setAttribute('aria-controls', id);
      b.textContent = name;
      const panel = document.createElement('div');
      panel.id = id; panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', b.id); panel.tabIndex = 0;
      art.before(panel); panel.append(art); panels.push(panel);
      bar.append(b); return b;
    });
    const select = (i, focus) => {
      tabs.forEach((b, j) => { const on = i === j; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; panels[j].hidden = !on; });
      if (focus) tabs[i].focus();
    };
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => select(i));
      b.addEventListener('keydown', (e) => {
        let j = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
        if (j !== null) { e.preventDefault(); select(j, true); }
      });
    });
    box.before(bar); box.classList.add('enh');
    const fromHash = arts.findIndex((a) => location.hash && $(`a[href="${location.hash.replace('#rv-', '/')}"]`, a));
    select(Math.max(fromHash, 0));
    addEventListener('beforeprint', () => panels.forEach((a) => { a.hidden = false; }));
  }
})();
