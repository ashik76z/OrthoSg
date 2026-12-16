'use strict';
// OrthoSG About page: Fig. 2 region highlighting (sticky on phones) and a gentle change-log reveal.
// Everything works without JavaScript: the list links and the full change log are plain HTML.
(() => {
  // keep the sticky mobile figure just below the sticky site header
  const site = document.querySelector('.site');
  const setTop = () => site && document.body.style.setProperty('--ab-top', `${site.offsetHeight}px`);
  setTop(); addEventListener('resize', setTop);

  const fig = document.querySelector('.ab-fig-eco .femur');
  const items = [...document.querySelectorAll('.ab-eco-list li[data-r]')];
  if (fig && items.length) {
    const parts = (r) => fig.querySelectorAll(`[data-r="${r}"]`);
    let pinned = null;
    const show = (r) => {
      fig.classList.toggle('has-on', !!r);
      fig.querySelectorAll('.on').forEach((el) => el.classList.remove('on'));
      items.forEach((li) => li.classList.toggle('on', li.dataset.r === r));
      if (r) parts(r).forEach((el) => el.classList.add('on'));
      document.dispatchEvent(new CustomEvent('ab-region', { detail: r || null }));
    };
    const pin = (r) => {
      pinned = pinned === r ? null : r;
      items.forEach((li) => li.querySelector('.ab-region').setAttribute('aria-pressed', li.dataset.r === pinned));
      show(pinned);
    };
    items.forEach((li) => {
      const r = li.dataset.r;
      li.querySelector('.ab-region').addEventListener('click', () => pin(r));
      li.addEventListener('mouseenter', () => show(r));
      li.addEventListener('mouseleave', () => show(pinned));
    });
    // pointer on the drawing selects the matching list entry (keyboard users use the list)
    fig.addEventListener('click', (e) => {
      const el = e.target.closest('[data-r]');
      if (!el) return;
      const r = el.dataset.r;
      pin(r);
      const btn = items.find((li) => li.dataset.r === r)?.querySelector('.ab-region');
      btn?.focus({ preventScroll: true });
    });
    fig.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-r]'); if (el) show(el.dataset.r); });
    fig.addEventListener('mouseleave', () => show(pinned));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pinned) pin(pinned); });
  }

  // change log: reveal entries below the fold as they arrive; off for reduced motion or without IntersectionObserver
  const logItems = [...document.querySelectorAll('.ab-log li')];
  if (!logItems.length || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const below = logItems.filter((li) => li.getBoundingClientRect().top > innerHeight);
  if (!below.length) return;
  document.body.classList.add('reveal');
  below.forEach((li) => li.classList.add('pre'));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.remove('pre'); io.unobserve(en.target); } });
  }, { threshold: 0 });
  below.forEach((li) => io.observe(li));
  addEventListener('beforeprint', () => below.forEach((li) => li.classList.remove('pre')));
})();
