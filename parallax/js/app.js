/* PARALLAX app: the opening lesson, Change one thing, practice and the case list.
   Nothing is stored, sent or typed in: no accounts, no storage, no network, no free-text boxes. */
(function (root) {
  "use strict";
  const P = root.Parallax, E = P.engine, T = P.teach, CASES = P.cases, PR = P.practice, fmt = P.stage.fmt;
  const $ = (s, r) => (r || document).querySelector(s);
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k);
    return n;
  }
  const byId = (id) => CASES.find((c) => c.id === id);
  const CONF = [["guess", "A guess"], ["fairly-sure", "Fairly sure"], ["certain", "Certain"]];
  const VERDICT = {
    correct: "Correct", wrong: "Not this time", "warranted-uncertainty": "Warranted uncertainty",
    "unsupported-guess": "Not supported by this view", "unwarranted-uncertainty": "The view does show it",
  };
  const answerText = (c, id) => (c.question.choices.find((x) => x.id === id) || {}).text || id;
  let uid = 0;

  // a radio group laid out as large tiles: keyboard, touch and screen readers work without extra code
  function choices(legend, list, onPick, name) {
    const nm = name || "px-" + ++uid;
    const fs = h("fieldset", { class: "px-choices" }, h("legend", { text: legend }));
    for (const [id, text] of list) {
      const inp = h("input", { type: "radio", name: nm, value: id, onchange: () => onPick(id) });
      fs.append(h("label", { class: "px-choice" }, inp, h("span", { text })));
    }
    return fs;
  }
  const primary = (text, onclick, disabled) => h("button", { type: "button", class: "px-btn px-primary", onclick, disabled });
  function setPrimary(btn, text) { btn.textContent = text; return btn; }
  const quiet = (text, onclick, extra) => h("button", Object.assign({ type: "button", class: "px-btn", onclick }, extra || {}), text);
  const note = (text, cls) => h("p", { class: "px-note " + (cls || "") }, text);

  // ---- view control under the images: presets, a slider for both models together, a live readout ------------------
  function viewControl(host, stage, opts) {
    host.textContent = "";
    const out = h("output", { class: "px-out", "aria-live": "off" });
    const slider = h("input", { type: "range", min: -90, max: 90, step: 1, value: stage.state.view, "aria-label": "Viewing angle in degrees (turns both models together)" });
    const set = (v, animate) => {
      slider.value = Math.round(v);
      out.textContent = `${Math.round(v)}°`;
      if (animate) stage.turnTo(v, () => opts.onView && opts.onView(v)); else { stage.set({ view: v }, "quick"); opts.onView && opts.onView(v); }
    };
    slider.addEventListener("input", () => set(+slider.value, false));
    slider.addEventListener("change", () => { stage.render("full"); });
    const presets = h("div", { class: "px-presets", role: "group", "aria-label": "Views" });
    for (const v of opts.presets) presets.append(quiet(v === 0 ? "Front 0°" : Math.abs(v) === 90 ? `Side ${v}°` : `${v}°`, () => set(v, true), { "data-view": v }));
    const wrap = h("div", { class: "px-viewrow" }, presets, h("label", { class: "px-slider" }, h("span", { class: "px-sl-l", text: "Turn both" }), slider, out));
    host.append(wrap);
    out.textContent = `${Math.round(stage.state.view)}°`;
    const api = {
      lock(locked) { slider.disabled = locked; presets.querySelectorAll("button").forEach((b) => (b.disabled = locked)); host.classList.toggle("px-locked", locked); },
      set, slider,
    };
    api.lock(!!opts.locked);
    return api;
  }

  // ---- one case, worked through: used by the lesson (student or resident) and by practice ---------------------------
  function runCase(ui, opts) {
    const c = opts.case, r = T.resolve(c, c.variants[opts.pairIndex || 0].id);
    const level = opts.level || "student";
    const st = { step: "predict", first: null, second: null, chosenView: null, judgement: null, gone: null, measured: null };
    const stage = ui.stage;
    stage.stopMeasure();
    stage.set({ poses: { A: r.A, B: r.B }, view: c.start.view, mode: c.start.mode, landmarks: false, ghost: false, marks: [] }, "full");
    const vc = viewControl(ui.viewctl, stage, { presets: [c.start.view, ...c.next_views], locked: true, onView: (v) => onView(v) });
    ui.label.textContent = opts.label || "";

    function onView(v) {
      const moved = Math.round(v) !== c.start.view;
      if (st.step === "second" && level === "student" && moved !== !!st.moved) { st.moved = moved; paint(); }
      if (st.step === "reveal") reveal(v);
    }

    const panel = ui.panel;
    function paint() {
      panel.textContent = "";
      const steps = ["Predict", level === "resident" ? "Choose a view" : "Second view", "Reveal", "Fresh pair"];
      const at = { predict: 0, choose: 1, second: 1, reveal: 2 }[st.step];
      panel.append(h("ol", { class: "px-steps", "aria-label": "Steps" }, steps.map((s, i) => h("li", { "aria-current": i === at ? "step" : null, class: i < at ? "done" : "" }, s))));
      ({ predict, choose, second, reveal: () => reveal(stage.state.view) })[st.step]();
    }

    function answerBlock(heading, onDone, btnText) {
      let a = null, conf = null;
      const btn = setPrimary(primary("", () => onDone(a, conf), true), btnText);
      const ready = () => (btn.disabled = !(a && conf));
      panel.append(
        choices(heading, c.question.choices.map((x) => [x.id, x.text]), (id) => { a = id; ready(); }),
        choices("How sure are you?", CONF, (id) => { conf = id; ready(); }),
        btn,
      );
    }

    function predict() {
      panel.append(h("p", { class: "px-prompt", text: c.prompts[level === "resident" ? "resident" : "student"] }));
      answerBlock(c.question.text, (a, conf) => {
        st.first = { answer: a, confidence: conf, view: c.start.view, judged: T.judge(r, a, c.start.view) };
        st.step = level === "resident" ? "choose" : "second";
        if (level !== "resident") vc.lock(false);
        paint();
      }, "Lock in my prediction");
    }

    function firstFeedback() {
      const j = st.first.judged;
      return h("div", { class: "px-feedback", role: "status" },
        h("p", {}, h("b", { text: "Your prediction: " }), `${answerText(c, st.first.answer)} (${CONF.find((x) => x[0] === st.first.confidence)[1].toLowerCase()}).`),
        j.verdict === "warranted-uncertainty" || j.verdict === "unsupported-guess" ? h("p", { text: j.text }) : h("p", { text: "Kept for now. You will see how it holds up." }));
    }

    // resident: commit to one view, and say what would change the judgement, before seeing it
    function choose() {
      panel.append(firstFeedback());
      let view = null, jd = null;
      const btn = setPrimary(primary("", () => {
        st.chosenView = view; st.judgement = jd; st.step = "second";
        vc.set(view, true); vc.lock(true); paint();
      }, true), "Show me that view");
      const ready = () => (btn.disabled = !(view != null && jd));
      panel.append(
        choices("Pick one more view, before you see it", c.next_views.map((v) => [String(v), `${v}°`]), (v) => { view = +v; ready(); }),
        choices(c.judgement.text, c.judgement.choices.map((x) => [x.id, x.text]), (id) => { jd = id; ready(); }),
        btn,
      );
    }

    function second() {
      if (level === "student") {
        panel.append(firstFeedback());
        const moved = Math.round(stage.state.view) !== c.start.view;
        panel.append(h("p", { class: "px-prompt" }, moved ? `Now at ${Math.round(stage.state.view)}°. Answer again from what this view shows.` : "Choose a second view under the images. Both models turn together."));
        if (!moved) return;
      } else {
        panel.append(h("p", { class: "px-prompt", text: `This is the view you chose: ${st.chosenView}°. Answer again.` }));
      }
      answerBlock(c.question.text, (a, conf) => {
        const v = Math.round(stage.state.view);
        st.second = { answer: a, confidence: conf, view: v, judged: T.judge(r, a, v) };
        st.step = "reveal"; vc.lock(false);
        stage.set({ landmarks: ["lower block centre", "lower far end", "upper end centre"] });
        paint();
        if (opts.onAnswered) opts.onAnswered(st);
      }, "Check my answer");
    }

    function reveal(v) {
      const keep = panel.querySelector(".px-reveal");
      const view = Math.round(v);
      const x = T.explain(r, view), t = T.truth(r), identical = E.sameImage(r.A, r.B, view);
      if (keep) { // live update while the learner scrubs
        keep.querySelector(".px-live").textContent = liveLine(view, x, identical);
        if (identical && x.change.key && st.gone == null) st.gone = view;
        const g = keep.querySelector(".px-gone");
        if (g && st.gone != null) g.textContent = goneLine();
        return;
      }
      const j2 = st.second.judged, j1 = st.first.judged;
      const box = h("div", { class: "px-reveal" });
      box.append(
        h("p", { class: "px-verdict " + (j2.good ? "ok" : "no") }, h("b", { text: VERDICT[j2.verdict] + ". " }), j2.text),
        h("p", {}, h("b", { text: "Answer: " }), truthLine(t)),
        h("p", {}, h("b", { text: "Your first prediction, revisited: " }), `${answerText(c, st.first.answer)} at ${c.start.view}°, ${VERDICT[j1.verdict].toLowerCase()}.`),
        h("h3", { text: "What the first view lost" }), h("p", { text: x.lost }),
        h("h3", { text: "What turning showed" }), h("p", { text: x.found }),
        h("p", { class: "px-live", "aria-live": "polite", text: liveLine(view, x, identical) }),
      );
      // an approved clinical line for this case: exact wording, its sources, and the approval it carries
      for (const cl of (P.clinical || []).filter((k) => k.cases.includes(c.id) && k.slot === "reveal-after-found")) {
        box.insertBefore(h("aside", { class: "px-clinical", "aria-label": "Clinical link" },
          h("p", { text: cl.text }),
          h("p", { class: "px-src" }, "Sources: ", ...cl.sources.flatMap((s, i) => [i ? "; " : "", h("a", { href: s.doi ? "https://doi.org/" + s.doi : "https://pubmed.ncbi.nlm.nih.gov/" + s.pmid + "/", rel: "noopener", target: "_blank" }, `${s.title} (${s.journal}, ${s.year})`)]), "."),
          h("p", { class: "px-src", text: `Approved for this exact wording by ${cl.approved_by}, ${cl.approved_on.split("-").reverse().map((x, i) => (i === 1 ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+x - 1] : String(+x))).join(" ")}.` })), box.querySelector(".px-live"));
      }
      if (level === "resident" && st.chosenView != null) {
        const rk = T.rankViews(r);
        const jdOk = c.judgement.choices.find((q) => q.id === st.judgement)?.changes;
        box.append(h("p", {}, h("b", { text: "Your choice of view: " }),
          `${st.chosenView}°. Landmark shift at each offered view: ${rk.list.map((q) => `${q.view}° ${fmt(q.shift)} u`).join(", ")}. ` +
          (rk.list.every((q) => Math.abs(q.shift - rk.list[0].shift) < 0.005) ? "No view separates them more than another." : `The most telling was ${rk.best}°.`) +
          (jdOk ? " You named what would change your judgement." : ` What would change it: ${c.judgement.choices.find((q) => q.changes).text.toLowerCase()}.`)));
      }
      if (x.change.key && !T.decides(c, c.start.view)) {
        box.append(h("p", { class: "px-gone", text: st.gone != null ? goneLine() : "Now drag the slider back towards the start view and watch for the point where the difference disappears." }));
      }
      // drawing task: precision is kept apart from accuracy
      const mt = T.measureTruth(r, view);
      const mbox = h("div", { class: "px-measure" },
        h("p", {}, h("b", { text: "Measure it. " }), c.measure.text, " Click or tap two points on ", h("b", { text: "model " + mt.side }), ", or use the arrow keys and Enter."),
        h("div", { class: "px-row" }, quiet("Start measuring", () => { stage.set({ landmarks: [c.measure.from, c.measure.to] }); stage.startMeasure(mt.side, "line"); stage.figs.find((f) => f.name === mt.side).frame.focus(); }), quiet("Clear", () => stage.clearMeasure())),
        h("p", { class: "px-mres", "aria-live": "polite" }));
      stage.state.onMeasure = (m) => {
        const res = mbox.querySelector(".px-mres");
        if (!m || !m.lines.length) { res.textContent = ""; return; }
        const now = T.measureTruth(r, Math.round(stage.state.view));
        const got = T.measureFromLine(c.measure.kind, m.points[0], m.points[1]);
        st.measured = Math.abs(got - now.value);
        res.textContent = `You measured ${fmt(got, now.unit === "°" ? 0 : 2)}${now.unit === "°" ? "°" : " u"} in this view (projected). The model gives ${fmt(now.value, now.unit === "°" ? 0 : 2)}${now.unit === "°" ? "°" : " u"} in this view: off by ${fmt(st.measured, now.unit === "°" ? 0 : 2)}${now.unit === "°" ? "°" : " u"}. Projected values change with the view; the 3D pose does not.`;
      };
      box.append(mbox);
      if (opts.onDone) box.append(primary("", () => { stage.stopMeasure(); opts.onDone(st); }), h("span"));
      else box.append(freshPair());
      panel.append(box);
      if (opts.onDone) box.querySelector(".px-primary").textContent = opts.doneText || "Next case";
    }
    const goneLine = () => `The difference disappeared at ${st.gone}°. Mathematically it is zero only where sin θ (or cos θ) is zero; just beside that it is smaller than one pixel.`;
    function liveLine(view, x, identical) {
      if (identical) return `At ${view}°: the two images are identical, pixel for pixel.`;
      const px = x.shift * E.grid(P.stage.FULL).scale;
      return `At ${view}°: the largest landmark difference on screen is ${fmt(x.shift)} u, about ${px < 10 ? fmt(px, 1) : Math.round(px)} pixels${px < 1 ? ": less than one pixel, so it is hard to see although grey levels still differ" : ""}.`;
    }
    function truthLine(t) {
      const ch = T.change(r);
      if (t === "neither" && !ch.key) return "Neither. A and B are the same.";
      const who = t === "A" || t === "B" ? t : null;
      const k = ch.key, val = Math.abs(ch.value), unit = k ? E.VARIABLES[k].unit : "";
      const what = { depth: ch.value > 0 ? "towards you" : "away from you", lateral: ch.value > 0 ? "to the right" : "to the left", shorten: "up into the joint", bend: "", turn: "about its own axis" }[k] || "";
      const desc = k ? `${E.VARIABLES[k].label.toLowerCase()} of ${fmt(val, unit === "°" ? 0 : 2)}${unit === "°" ? "°" : " u"}${what ? " " + what : ""}` : "";
      if (c.question.kind === "difference") return t === "none" ? "Nothing differs." : `${answerText(c, t)}: ${desc}.`;
      if (c.question.kind === "bent-toward") return who ? `${who}, bent ${fmt(Math.abs(r[who].bend), 0)}° towards you; the other is bent the same amount away.` : "Neither is bent towards you.";
      if (who) return `${who}: ${desc}.`;
      return `Neither. ${k ? "The change was " + desc + "." : ""}`;
    }
    function freshPair() {
      const vids = c.variants.map((v) => v.id);
      const go = (i, label) => opts.onFresh && opts.onFresh(i, label);
      const row = h("div", { class: "px-row px-fresh" });
      const rev = vids.indexOf("reversed"), rem = vids.indexOf("removed");
      const next = (opts.pairIndex + 1) % c.variants.length;
      row.append(h("button", { type: "button", class: "px-btn px-primary", onclick: () => go(next, "Same case, new pair") }, "Try a fresh pair"));
      if (rev >= 0) row.append(quiet("Reverse the hidden change", () => go(rev, "Same case, hidden change reversed")));
      if (rem >= 0) row.append(quiet("Remove it", () => go(rem, "Same case, hidden change removed")));
      return h("div", {}, h("h3", { text: "Next" }), row);
    }
    paint();
    return st;
  }

  // ---- Lesson ---------------------------------------------------------------------------------------------------------
  function lesson() {
    const view = $("#v-lesson");
    const ui = { stage: P.stage.create($("#lesson-stage")), viewctl: $("#lesson-viewctl"), panel: $("#lesson-panel"), label: $("#lesson-label") };
    const q = new URLSearchParams(location.search);
    let c = byId(q.get("case")) || CASES[0], pair = Math.max(0, Math.min(c.variants.length - 1, parseInt(q.get("pair") || "1", 10) - 1 || 0));
    let level = q.get("level") === "resident" ? "resident" : "student";
    const lv = $("#lesson-level");
    function start(label) {
      $("#lesson-title").textContent = c.title;
      $("#lesson-h").textContent = c.question.text;
      lv.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.level === level)));
      runCase(ui, { case: c, pairIndex: pair, level, label, onFresh: (i, l) => { pair = i; start(l); } });
    }
    lv.addEventListener("click", (e) => { const b = e.target.closest("button[data-level]"); if (!b) return; level = b.dataset.level; start(""); });
    start("");
    return { open(id, lvl) { c = byId(id) || c; pair = 0; if (lvl) level = lvl; start(""); } };
  }

  // ---- Change one thing -----------------------------------------------------------------------------------------------
  function lab() {
    const stage = P.stage.create($("#lab-stage"), { names: ["single"] });
    const S = { pose: E.pose({}), view: 0, mode: "projection", key: "depth", undo: [] };
    const panel = $("#lab-panel"), msg = $("#lab-msg");
    const sl = $("#lab-slider"), out = $("#lab-value"), locked = $("#lab-locked"), facts = $("#lab-facts"), mres = $("#lab-mres");
    const unitOf = (k) => E.VARIABLES[k].unit;
    const value = (k) => (k === "theta" ? S.view : S.pose[k]);
    const show = (k, v) => `${fmt(v, unitOf(k) === "°" ? 0 : 2)}${unitOf(k) === "°" ? "°" : " u"}`;
    function sync(quality) {
      const V = E.VARIABLES[S.key];
      sl.min = V.min; sl.max = V.max; sl.step = V.step; sl.value = value(S.key);
      sl.setAttribute("aria-label", V.label);
      out.textContent = show(S.key, value(S.key));
      locked.textContent = "";
      for (const k of Object.keys(E.VARIABLES)) if (k !== S.key) locked.append(h("li", {}, h("span", { class: "px-lock", "aria-hidden": "true" }), `${E.VARIABLES[k].label}: ${show(k, value(k))} (locked)`));
      stage.set({ poses: { single: S.pose }, view: S.view, mode: S.mode }, quality || "full");
      const L = E.landmarks(S.pose);
      facts.textContent = "";
      facts.append(
        h("li", {}, `3D lower segment length, block to far end: ${fmt(E.trueDistance(S.pose, "lower block centre", "lower far end"))} u (never changes)`),
        h("li", {}, `3D position of the lower centre: x ${fmt(L["lower centre"][0])}, y ${fmt(L["lower centre"][1])}, z ${fmt(L["lower centre"][2])} u`),
        h("li", {}, `Projected position of the lower centre at ${Math.round(S.view)}°: ${fmt(E.project(L["lower centre"], S.view).x)} u across, ${fmt(E.project(L["lower centre"], S.view).y)} u up`),
      );
      $("#lab-undo").disabled = !S.undo.length;
    }
    function change(k, v, quality) {
      if (k === "theta") { S.view = Math.max(-90, Math.min(90, v)); msg.textContent = ""; sync(quality); return; }
      const res = E.setOne(S.pose, k, v);
      S.pose = res.pose;
      msg.textContent = res.blocked ? (res.reason === "contact" ? `Stopped at ${show(k, S.pose[k])}: any further and the lower segment would touch the fixed upper segment.` : `Stopped at ${show(k, S.pose[k])}: any further and part of the model would leave the image at some view.`) : "";
      sync(quality);
    }
    const remember = () => { S.undo.push({ pose: Object.assign({}, S.pose), view: S.view }); if (S.undo.length > 100) S.undo.shift(); };
    $("#lab-var").addEventListener("change", (e) => { S.key = e.target.value; sync(); });
    sl.addEventListener("pointerdown", remember); sl.addEventListener("keydown", (e) => { if (/Arrow|Page|Home|End/.test(e.key)) remember(); });
    sl.addEventListener("input", () => change(S.key, +sl.value, "quick"));
    sl.addEventListener("change", () => stage.render("full"));
    $("#lab-minus").addEventListener("click", () => { remember(); change(S.key, value(S.key) - E.VARIABLES[S.key].step); });
    $("#lab-plus").addEventListener("click", () => { remember(); change(S.key, value(S.key) + E.VARIABLES[S.key].step); });
    $("#lab-front").addEventListener("click", () => { remember(); S.view = 0; stage.turnTo(0, () => sync()); });
    $("#lab-side").addEventListener("click", () => { remember(); S.view = 90; stage.turnTo(90, () => sync()); });
    $("#lab-reset").addEventListener("click", () => { remember(); S.pose = E.pose({}); S.view = 0; msg.textContent = "Back to the starting pose and the front view."; sync(); });
    $("#lab-undo").addEventListener("click", () => { const u = S.undo.pop(); if (!u) return; S.pose = u.pose; S.view = u.view; msg.textContent = "Undone."; sync(); });
    $("#lab-mode").addEventListener("change", (e) => { S.mode = e.target.value; sync(); });
    $("#lab-ghost").addEventListener("change", (e) => stage.set({ ghost: e.target.checked }));
    $("#lab-marks").addEventListener("change", (e) => stage.set({ landmarks: e.target.checked ? ["lower centre", "lower block centre", "lower far end", "upper end centre", "fixed reference bead"] : false }));
    const tool = (t) => { stage.startMeasure("single", t); stage.figs[0].frame.focus(); mres.textContent = t === "angle" ? "Draw two lines: four points." : "Draw one line: two points."; };
    $("#lab-line").addEventListener("click", () => tool("line"));
    $("#lab-angle").addEventListener("click", () => tool("angle"));
    $("#lab-clear").addEventListener("click", () => { stage.clearMeasure(); mres.textContent = ""; });
    stage.state.onMeasure = (m) => {
      if (!m || !m.lines.length) { mres.textContent = ""; return; }
      const parts = m.lines.map((l, i) => `Line ${i + 1}: ${fmt(l.length)} u long (${fmt(Math.abs(l.dx))} across, ${fmt(Math.abs(l.dy))} up and down), ${fmt(l.fromVertical, 0)}° from vertical`);
      if (m.angle != null) parts.push(`Angle between the lines: ${fmt(m.angle, 0)}°`);
      mres.textContent = parts.join(". ") + ". These are projected values in this view, in model units, not 3D values.";
    };
    sync();
    return { refresh: () => sync() };
  }

  // ---- Practice ---------------------------------------------------------------------------------------------------------
  function practice() {
    let session = PR.create(CASES);
    const ui = { stage: P.stage.create($("#practice-stage")), viewctl: $("#practice-viewctl"), panel: $("#practice-panel"), label: $("#practice-label") };
    const mapEl = $("#practice-map");
    function paintMap() {
      const rows = PR.summary(session);
      mapEl.textContent = "";
      const t = h("table", { class: "px-map" }, h("caption", { text: "Your learning map (this page only; reloading forgets it)" }),
        h("thead", {}, h("tr", {}, ["Concept", "Tried", "Final answer right", "First answer fitted the view", "Confidence (guess · fairly · certain)", "Certain but wrong", "Drawing error"].map((x) => h("th", { scope: "col", text: x })))),
        h("tbody", {}, rows.map((r) => h("tr", {}, h("th", { scope: "row", text: r.concept }), h("td", { text: String(r.attempts) }),
          h("td", { text: r.accuracy == null ? "–" : `${Math.round(r.accuracy * 100)}%` }),
          h("td", { text: r.firstView == null ? "–" : `${Math.round(r.firstView * 100)}%` }),
          h("td", { text: `${r.confidence.guess} · ${r.confidence["fairly-sure"]} · ${r.confidence.certain}` }),
          h("td", { text: String(r.confidentMisses) }), h("td", { text: r.precision == null ? "–" : fmt(r.precision) })))));
      mapEl.append(t);
    }
    function nextItem() {
      const item = PR.next(session);
      paintMap();
      if (!item) {
        ui.panel.textContent = "";
        ui.label.textContent = "";
        ui.panel.append(h("h3", { text: "Session complete" }), note("Your map is above. It lives only in this page: reload and it is gone."), primary("", () => { session = PR.create(CASES); nextItem(); }));
        ui.panel.querySelector(".px-primary").textContent = "Start again";
        return;
      }
      const c = byId(item.caseId), idx = c.variants.findIndex((v) => v.id === item.variantId);
      $("#practice-title").textContent = c.title;
      runCase(ui, {
        case: c, pairIndex: idx, level: "resident",
        label: item.repeat ? "Repeat: same case family, new pair" : `Case ${PR.freshNumber(session)} of ${CASES.length}`,
        doneText: "Next case",
        onDone: (st) => {
          PR.record(session, { first: st.first.judged, final: st.second.judged, firstConfidence: st.first.confidence, finalConfidence: st.second.confidence, drawError: st.measured });
          nextItem();
        },
      });
    }
    nextItem();
  }

  // ---- Cases --------------------------------------------------------------------------------------------------------------
  function caseList(open) {
    const list = $("#cases-list");
    for (const c of CASES) {
      list.append(h("li", { class: "px-case" },
        h("h3", { text: c.title }),
        h("p", { text: c.prompts.student }),
        h("p", { class: "px-meta", text: `${c.variants.length} pairs · starts at ${c.start.view}° · record ${c.id} r${c.revision}` }),
        h("div", { class: "px-row" },
          quiet("Student lesson", () => open(c.id, "student")),
          quiet("Resident challenge", () => open(c.id, "resident")),
          h("a", { class: "px-btn", href: `examiner/index.html?case=${encodeURIComponent(c.id)}` }, "Faculty viva"))));
    }
  }

  // ---- routing between the four views ---------------------------------------------------------------------------------------
  function router(views) {
    const show = () => {
      const id = (location.hash || "#lesson").slice(1);
      const target = views.includes(id) ? id : "lesson";
      for (const v of views) { $("#v-" + v).hidden = v !== target; const a = $(`.px-nav a[href="#${v}"]`); if (a) { if (v === target) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); } }
      if (target === "change" && !router.lab) router.lab = lab();
      if (target === "practice" && !router.practice) router.practice = practice();
    };
    addEventListener("hashchange", show);
    show();
  }

  function boot() {
    document.documentElement.classList.add("px-ready");
    const L = lesson();
    caseList((id, lvl) => { location.hash = "#lesson"; L.open(id, lvl); scrollTo(0, 0); });
    router(["lesson", "change", "practice", "cases"]);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})(typeof self !== "undefined" ? self : this);
