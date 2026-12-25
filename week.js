'use strict';
// Home "This week" links: names the current viva card (same Monday 08:00 Singapore change as /viva) and a drill on its topic.
// Data comes from /site-data.js. If anything is missing the plain links in the page stay as they are.
(() => {
  const O = window.OSG, viva = document.getElementById('wk-viva'), drill = document.getElementById('wk-drill');
  if (!O || !O.vivaCards || !O.vivaCycle || !viva) return;
  const w = Math.floor((Date.now() / 864e5 + 3) / 7), slot = w % O.vivaCycle, round = Math.floor(w / O.vivaCycle);
  const list = O.vivaCards.filter((c) => c.week === slot + 1), card = list[round % list.length];
  if (!card) return;
  viva.textContent = `Viva: ${card.title}`; viva.href = `/viva?card=${encodeURIComponent(card.slug)}`;
  const topic = O.topics.find((t) => t.steps.some((s) => s.href.endsWith(`card=${card.slug}`)));
  const step = topic && topic.steps.find((s) => s.kind === 'Practice lab');
  if (step && drill) { drill.textContent = `Drill: ${step.label}`; drill.href = step.href; }
})();
