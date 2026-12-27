/* PARALLAX examiner view: three progressive prompts, concealed notes computed from the case geometry, a clean
   print sheet and a learner link that carries only the case and pair number. Nothing is stored or sent. */
(function (root) {
  "use strict";
  const P = root.Parallax, E = P.engine, T = P.teach, CASES = P.cases, fmt = P.stage.fmt;
  const $ = (s) => document.querySelector(s);
  const h = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };

  // the learner link: case id and pair number only (never a variant name, answer, note or progress)
  function learnerLink(base, caseId, pairIndex) {
    return `${base}?case=${encodeURIComponent(caseId)}&pair=${pairIndex + 1}`;
  }
  root.Parallax.learnerLink = learnerLink;

  function boot() {
    const stage = P.stage.create($("#ex-stage"));
    const sc = $("#ex-case"), sp = $("#ex-pair");
    for (const c of CASES) { const o = h("option", c.title); o.value = c.id; sc.append(o); }
    const q = new URLSearchParams(location.search);
    if (CASES.some((c) => c.id === q.get("case"))) sc.value = q.get("case");
    let shown = 1, c, r, pair = 0;
    function load() {
      c = CASES.find((x) => x.id === sc.value) || CASES[0];
      sp.textContent = "";
      c.variants.forEach((v, i) => { const o = h("option", `Pair ${i + 1}`); o.value = i; sp.append(o); });
      sp.value = Math.min(pair, c.variants.length - 1); pair = +sp.value;
      r = T.resolve(c, c.variants[pair].id);
      shown = 1;
      stage.set({ poses: { A: r.A, B: r.B }, view: c.start.view, mode: c.start.mode });
      vc();
      paint();
    }
    function vc() {
      const host = $("#ex-viewctl"); host.textContent = "";
      const row = h("div", null, "px-viewrow"), pre = h("div", null, "px-presets");
      for (const v of [c.start.view, ...c.next_views]) { const b = h("button", v === 0 ? "Front 0°" : `${v}°`, "px-btn"); b.type = "button"; b.onclick = () => { stage.turnTo(v, sync); sl.value = v; }; pre.append(b); }
      const lab = h("label", null, "px-slider"), sl = document.createElement("input"), out = h("output", `${c.start.view}°`, "px-out");
      sl.type = "range"; sl.min = -90; sl.max = 90; sl.step = 1; sl.value = c.start.view; sl.setAttribute("aria-label", "Viewing angle in degrees (turns both models together)");
      sl.oninput = () => { stage.set({ view: +sl.value }, "quick"); out.textContent = `${sl.value}°`; sync(); };
      function sync() { out.textContent = `${Math.round(stage.state.view)}°`; notes(); }
      lab.append(h("span", "Turn both", "px-sl-l"), sl, out); row.append(pre, lab); host.append(row);
    }
    function paint() {
      $("#ex-title").textContent = `${c.title} · pair ${pair + 1}`;
      const ol = $("#ex-prompts"); ol.textContent = "";
      c.prompts.examiner.forEach((p, i) => { const li = h("li", p); if (i >= shown) li.hidden = true; ol.append(li); });
      $("#ex-next").disabled = shown >= 3;
      $("#ex-next").textContent = shown >= 3 ? "All three prompts shown" : `Show prompt ${shown + 1} of 3`;
      notes();
      const base = new URL("../index.html", location.href).href.replace(/[?#].*$/, "");
      $("#ex-link").textContent = learnerLink(base, c.id, pair);
    }
    function notes() {
      const v = Math.round(stage.state.view), x = T.explain(r, v), rk = T.rankViews(r), t = T.truth(r);
      const body = $("#ex-notes-body"); body.textContent = "";
      const ans = (c.question.choices.find((q) => q.id === t) || {}).text || t;
      body.append(
        h("p", `Answer: ${ans}. Pair label: ${c.variants[pair].label}.`),
        h("p", T.decides(c, c.start.view) ? `The start view (${c.start.view}°) can decide this.` : `The start view (${c.start.view}°) cannot decide this: "I can’t tell from this view" is the warranted first answer.`),
        h("p", `Landmark shift at the offered views: ${rk.list.map((q) => `${q.view}° ${fmt(q.shift)} u`).join(", ")}.`),
        h("p", `At ${v}°: ${x.lost} ${x.found}`),
      );
      const ul = h("ul"); for (const n of c.discussion) ul.append(h("li", n)); body.append(ul);
    }
    sc.onchange = () => { pair = 0; load(); };
    sp.onchange = () => { pair = +sp.value; load(); };
    $("#ex-next").onclick = () => { shown = Math.min(3, shown + 1); paint(); };
    $("#ex-copy").onclick = () => { const t = $("#ex-link").textContent; if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => ($("#ex-copy").textContent = "Copied"), () => {}); };
    let wasOpen = false;
    addEventListener("beforeprint", () => { wasOpen = $("#ex-notes").open; $("#ex-notes").open = true; document.querySelectorAll("#ex-prompts li").forEach((li) => (li.hidden = false)); });
    addEventListener("afterprint", () => { $("#ex-notes").open = wasOpen; paint(); });
    $("#ex-print").onclick = () => print();
    load();
  }
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot(); }
})(typeof self !== "undefined" ? self : this);
