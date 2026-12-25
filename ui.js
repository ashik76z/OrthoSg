'use strict';
// OrthoSG interface motion (Dec 2026 board): a reading-progress bar and staggered scroll reveals.
// Only blocks that start below the fold are hidden, so nothing flashes and nothing hides without JavaScript.
// Nothing runs when the visitor prefers reduced motion. Game boards are never touched (they sit outside #main).
(() => {
  const main = document.getElementById('main');
  if (!main) return;
  if (!document.querySelector('.ui-progress')) {
    const bar = document.createElement('div');
    bar.className = 'ui-progress'; bar.setAttribute('aria-hidden', 'true');
    document.body.prepend(bar);
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const groups = [
    '#main .cards > li', '#main .ed-paths li', '#main .ed-secondary a', '#main > section', '#main > .wrap > section',
    '#main .v-q > li', '#main .rs-steps > li', '#main article', 'footer.foot .foot-cols > *'
  ];
  const seen = new Set();
  const targets = [];
  for (const sel of groups) {
    let i = 0;
    for (const el of document.querySelectorAll(sel)) {
      if (seen.has(el) || [...seen].some((s) => s.contains(el))) continue;
      seen.add(el);
      el.style.setProperty('--ui-i', String(i++ % 6));
      targets.push(el);
    }
  }
  const fold = innerHeight * 0.92;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('ui-in'); e.target.classList.remove('ui-pre'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
  for (const el of targets) {
    if (el.getBoundingClientRect().top < fold || el.closest('[hidden]')) continue;
    el.classList.add('ui-pre');
    io.observe(el);
  }
  // a link to an anchor below the fold, search, print or find-in-page must never meet hidden text
  const reveal = () => document.querySelectorAll('.ui-pre').forEach((el) => { el.classList.remove('ui-pre'); el.classList.add('ui-in'); });
  addEventListener('hashchange', reveal); addEventListener('beforeprint', reveal);
  if (location.hash) reveal();
  setTimeout(() => { for (const el of document.querySelectorAll('.ui-pre')) if (el.getBoundingClientRect().top < innerHeight) { el.classList.remove('ui-pre'); el.classList.add('ui-in'); } }, 1500);
})();
