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
    '.ab-index-head', '.ab-res > li', '.ab-key > li', '.ab-status > article', '.ab-rules > section',
    '.ab-log > li', '.ab-invite h2', '.ab-routes > li', '.ab-micro'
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
