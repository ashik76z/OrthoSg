'use strict';
// OrthoSG home motion: opening reveal, cover drift, section reveals, the literature list's reading highlight.
// Progressive: without JavaScript, or with "reduce motion" set, everything is shown in place and nothing moves.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;
  if (!reduce) document.documentElement.classList.add('motion');
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add('hm-ready')));

  const groups = ['.round-head > *', '.rd', '.start-head > *', '.lit-intro > *', '.lit-feat', '.papers > li',
    '.editor .kicker', '.ed-body > *', '.close .sec-title', '.log > li', '.faqs > details', '.foot-state', '.foot-cols > *'];
  const items = [];
  groups.forEach((sel) => document.querySelectorAll(sel).forEach((el, i) => { el.style.setProperty('--i', String(Math.min(i, 6))); items.push(el); }));
  const rules = [...document.querySelectorAll('.round-list, .paths, .lit-feat, .log')];
  if (!reduce && 'IntersectionObserver' in window) {
    items.forEach((el) => el.classList.add('rv'));
    rules.forEach((el) => { el.classList.add('rule-in'); if (!items.includes(el)) items.push(el); });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => io.observe(el));
    addEventListener('beforeprint', () => items.forEach((el) => el.classList.add('in')));
  }

  const cover = document.querySelector('.hx-cover img'), open = document.querySelector('.hx');
  const papers = document.querySelector('.papers'), lis = papers ? [...papers.children] : [];
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const vh = innerHeight;
    if (!reduce && cover && open) cover.style.setProperty('--py', `${(Math.min(Math.max(scrollY, 0), open.offsetHeight) * 0.16).toFixed(1)}px`);
    if (papers) {
      const r = papers.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        let best = null, bestD = Infinity;
        lis.forEach((li) => { const b = li.getBoundingClientRect(); const d = Math.abs(b.top + b.height / 2 - vh * 0.5); if (d < bestD) { bestD = d; best = li; } });
        papers.classList.add('has-lit');
        lis.forEach((li) => li.classList.toggle('is-lit', li === best));
      } else papers.classList.remove('has-lit');
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
})();
