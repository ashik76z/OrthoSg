'use strict';
// OrthoSG literature digest: after 45 days without a new issue, say so with the date, on this device's clock.
// Works offline and keeps working if the monthly job stops. Mirrors archiveState in tools/literature/quarantine.mjs
// (tools/literature/release.test.mjs checks that both give the same answer). Stores and sends nothing.
(() => {
  const DAYS = 45, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dmy = (iso) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d} ${MON[m - 1]} ${y}`; };
  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  function state(issuedISO, nowISO) {
    const days = Math.floor((day(nowISO) - day(issuedISO)) / 86400000), archived = days > DAYS;
    return { days, archived, text: archived
      ? `Archive. No new issue since ${dmy(issuedISO)}, so papers added to PubMed after that are not covered.`
      : `Latest issue, released ${dmy(issuedISO)}.` };
  }
  globalThis.OSGArchive = { state, DAYS };
  if (typeof document === 'undefined') return;
  // Singapore date, whatever the device's time zone
  const now = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  document.querySelectorAll('[data-lit-issued]').forEach((el) => {
    const iso = el.getAttribute('data-lit-issued');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const s = state(iso, now);
    el.textContent = s.text;
    el.classList.toggle('archived', s.archived);
  });
})();
