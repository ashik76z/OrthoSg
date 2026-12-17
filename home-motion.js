'use strict';
// OrthoSG home motion (Dec 2026 preview): opening reveal, cover drift, section reveals,
// lit-paper highlight, growing axis, illustration previews that follow the pointer.
// Progressive: without JavaScript, or with "reduce motion" set, everything is shown in place and nothing moves.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;
  if (!reduce) document.documentElement.classList.add('motion');
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add('hm-ready')));
  setTimeout(() => document.querySelectorAll('.qa-opt').forEach((b) => b.classList.add('settled')), 1600);

  // optional Canva motion loop: plays only when motion is allowed and the file exists
  const vid = document.querySelector('.hm-cover video');
  if (vid) {
    if (reduce) vid.remove();
    else vid.addEventListener('error', () => vid.remove(), true);
  }

  // section reveals (staggered within each group)
  const groups = ['.today-head', '.today .pick', '.dir-head > *', '.dir > li', '.lit-intro', '.papers > li',
    '.finals-head > *', '.trainer', '.finals-more', '.recent .sec-title', '.axis > li', '.faq .sec-title', '.faqs > details'];
  const items = [];
  groups.forEach((sel) => document.querySelectorAll(sel).forEach((el, i) => { el.style.setProperty('--i', String(Math.min(i, 6))); items.push(el); }));
  const rule = document.querySelector('.dir');
  if (!reduce && 'IntersectionObserver' in window) {
    items.forEach((el) => el.classList.add('rv'));
    if (rule) { rule.classList.add('rv-rule'); items.push(rule); }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => io.observe(el));
    addEventListener('beforeprint', () => items.forEach((el) => el.classList.add('in')));
  }

  // scroll-linked: cover drift, lit paper, growing axis
  const cover = document.querySelector('.hm-cover'), open = document.querySelector('.hm-open');
  const papers = document.querySelector('.papers'), lis = papers ? [...papers.children] : [];
  const axis = document.querySelector('.axis');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const vh = innerHeight;
    if (!reduce && cover && open) cover.style.setProperty('--py', `${(Math.min(Math.max(scrollY, 0), open.offsetHeight) * 0.18).toFixed(1)}px`);
    if (papers) {
      const r = papers.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        let best = null, bestD = Infinity;
        lis.forEach((li) => { const b = li.getBoundingClientRect(); const d = Math.abs(b.top + b.height / 2 - vh * 0.5); if (d < bestD) { bestD = d; best = li; } });
        papers.classList.add('has-lit');
        lis.forEach((li) => li.classList.toggle('is-lit', li === best));
      } else papers.classList.remove('has-lit');
    }
    if (!reduce && axis) {
      const r = axis.getBoundingClientRect();
      axis.style.setProperty('--grow', Math.min(Math.max((vh * 0.85 - r.top) / r.height, 0), 1).toFixed(3));
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  onScroll();

  // Keep going: illustration rides up and down the audience column with the pointer, never over the title or description (fine pointers only)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.dir a').forEach((a) => {
      a.addEventListener('pointermove', (e) => {
        const b = a.getBoundingClientRect();
        a.style.setProperty('--py', `${Math.round(e.clientY - b.top)}px`);
      });
    });
  }
})();
