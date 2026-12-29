'use strict';
// Home "This week" link: names the current viva card (same Monday 08:00 Singapore change as /viva).
// Data comes from /site-data.js. If anything is missing the plain link in the page stays as it is.
(() => {
  const O = window.OSG, viva = document.getElementById('wk-viva');
  if (!O || !O.vivaCards || !O.vivaCycle || !viva) return;
  const w = Math.floor((Date.now() / 864e5 + 3) / 7), slot = w % O.vivaCycle, round = Math.floor(w / O.vivaCycle);
  const list = O.vivaCards.filter((c) => c.week === slot + 1), card = list[round % list.length];
  if (!card) return;
  viva.textContent = `This week: ${card.title}`; viva.href = `/viva?card=${encodeURIComponent(card.slug)}`;
})();
