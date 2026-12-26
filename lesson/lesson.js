'use strict';
// OrthoSG lessons: progress for this tab only (sessionStorage), cleared on Repeat or when the tab closes.
// Stores step numbers and two self-ratings; no clinical text, nothing sent. Without JavaScript every step is a plain link.
(() => {
  const list = document.querySelector('[data-ls]');
  document.querySelectorAll('[data-print]').forEach((b) => { b.hidden = false; b.addEventListener('click', () => window.print()); });
  // the tutor's print copy shows every folded answer, then folds them again
  let opened = [];
  addEventListener('beforeprint', () => { opened = [...document.querySelectorAll('details.ls-ans:not([open])')]; opened.forEach((d) => { d.open = true; }); });
  addEventListener('afterprint', () => { opened.forEach((d) => { d.open = false; }); opened = []; });
  if (!list) return;
  const KEY = `osg-lesson-${list.dataset.ls}`;
  const steps = [...list.querySelectorAll('.ls-step')];
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || { done: [], self: {} }; } catch { return { done: [], self: {} }; } };
  const write = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
  const next = document.querySelector('[data-ls-next]'), prog = document.querySelector('[data-ls-progress]'), bar = document.querySelector('[data-ls-bar]');
  const reset = document.querySelector('[data-ls-reset]'), self = document.querySelector('[data-ls-self]'), out = document.querySelector('[data-ls-self-out]');
  const paint = () => {
    const s = read();
    steps.forEach((li, i) => { const on = s.done.includes(i); li.classList.toggle('is-done', on); const b = li.querySelector('.ls-done'); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Done' : 'Mark as done'; });
    const n = s.done.length, first = steps.findIndex((_, i) => !s.done.includes(i));
    if (prog) prog.textContent = `${n} of ${steps.length} steps done. Kept in this tab only.`;
    if (bar) bar.style.width = `${Math.round((100 * n) / steps.length)}%`;
    if (next) {
      if (first < 0) { next.textContent = 'All steps done: finish below'; next.href = '#fin-h'; }
      else { const a = steps[first].querySelector('h2 a'); next.href = a.getAttribute('href'); next.textContent = `${n ? 'Next' : 'Start'}: ${steps[first].querySelector('.ls-k').textContent.replace(/^\d+\s*/, '').toLowerCase()}`; }
    }
    if (self) self.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', s.self[b.dataset.q] === b.dataset.v));
    if (out) out.textContent = s.self.right && s.self.sure ? `Points covered: ${s.self.right}. How sure you felt: ${s.self.sure}. These are separate on purpose: feeling sure is not the same as being right, and neither measures clinical competence.` : '';
  };
  steps.forEach((li, i) => {
    const b = li.querySelector('.ls-done'); b.hidden = false;
    b.addEventListener('click', () => { const s = read(); s.done = s.done.includes(i) ? s.done.filter((x) => x !== i) : [...s.done, i].sort((a, c) => a - c); write(s); paint(); });
    li.querySelector('h2 a').addEventListener('click', () => { const s = read(); if (!s.done.includes(i)) { s.done = [...s.done, i].sort((a, c) => a - c); write(s); } });
  });
  if (self) { self.hidden = false; self.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const s = read(); s.self[b.dataset.q] = b.dataset.v; write(s); paint(); })); }
  if (reset) { reset.hidden = false; reset.addEventListener('click', () => { try { sessionStorage.removeItem(KEY); } catch {} paint(); next?.focus(); }); }
  paint();
})();
