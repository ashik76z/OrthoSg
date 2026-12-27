/* PARALLAX stage: draws one or two models from the engine, with overlays and the measuring tool.
   Every pixel comes from engine.renderProjection / renderSurface. Measurements are kept in the projection plane's
   model units, so resizing or zooming the page never changes a reading. Touch, mouse and keyboard all work. */
(function (root) {
  "use strict";
  const P = root.Parallax, E = P.engine;
  const FULL = { w: 220, h: 364 }, QUICK = { w: 110, h: 182 };
  const reduce = () => root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fmt = (x, n = 2) => (Math.round(x * 10 ** n) / 10 ** n).toFixed(n);
  const el = (tag, attrs, kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) k === "text" ? (n.textContent = v) : n.setAttribute(k, v);
    for (const k of kids || []) if (k) n.append(k);
    return n;
  };

  function create(host, opts) {
    const o = Object.assign({ names: ["A", "B"], caption: true }, opts);
    const figs = o.names.map((name) => {
      const img = el("canvas", { class: "px-img", width: FULL.w, height: FULL.h, role: "img", "aria-label": "" });
      const ov = el("canvas", { class: "px-ov", width: FULL.w * 2, height: FULL.h * 2, "aria-hidden": "true" });
      const frame = el("div", { class: "px-frame" }, [img, ov]);
      const tag = el("span", { class: "px-tag", text: name === "single" ? "" : name });
      const cap = el("figcaption", { class: "px-cap" }, [
        el("b", { text: name === "single" ? "Model" : "Model " + name }),
        el("span", { class: "px-kind", text: "" }),
      ]);
      const fig = el("figure", { class: "px-fig", "data-model": name }, [el("div", { class: "px-framewrap" }, [frame, name === "single" ? null : tag]), o.caption ? cap : null]);
      host.append(fig);
      return { name, fig, img, ov, frame, cap };
    });
    const say = el("p", { class: "px-sr", "aria-live": "polite" });
    host.append(say);

    const S = { poses: {}, view: 0, mode: "projection", landmarks: false, ghost: false, marks: [], measure: null, describe: true, onMeasure: null, onRender: null };
    let pending = 0, refineTimer = 0, tween = 0;

    function kind() { return S.mode === "surface" ? "Schematic model · surface view" : "Schematic model · simulated projection"; }

    function draw(quality) {
      const size = quality === "quick" ? QUICK : FULL;
      for (const f of figs) {
        const pose = S.poses[f.name] || {};
        const r = S.mode === "surface" ? E.renderSurface(pose, S.view, size) : E.renderProjection(pose, S.view, size);
        if (f.img.width !== size.w) { f.img.width = size.w; f.img.height = size.h; }
        const ctx = f.img.getContext("2d");
        if (ctx) ctx.putImageData(new ImageData(r.rgba, size.w, size.h), 0, 0);
        f.cap.querySelector(".px-kind").textContent = `${kind()} · ${Math.round(S.view)}°`;
        f.img.setAttribute("aria-label", `${f.name === "single" ? "The model" : "Model " + f.name}: ${kind().toLowerCase()} seen from ${Math.round(S.view)} degrees.`);
        overlay(f);
      }
      if (S.describe) say.textContent = describe();
      if (S.onRender) S.onRender(S);
    }

    // a sentence that says what the images show, and nothing they do not
    function describe() {
      const v = Math.round(S.view);
      if (figs.length === 2) {
        const A = S.poses.A || {}, B = S.poses.B || {};
        const same = E.sameImage(A, B, S.view);
        if (same) return `View ${v} degrees: images A and B are identical.`;
        let best = null;
        for (const n of Object.keys(E.MODEL.landmarks.lower)) { const s = E.landmarkShift(A, B, n, S.view); const m = Math.hypot(s.dx, s.dy); if (!best || m > best.m) best = { n, m, s }; }
        const h = Math.abs(best.s.dx) >= Math.abs(best.s.dy);
        const amt = fmt(Math.abs(h ? best.s.dx : best.s.dy));
        const dir = h ? (best.s.dx > 0 ? "further right" : "further left") : best.s.dy > 0 ? "higher" : "lower";
        return `View ${v} degrees: images A and B differ. In B the ${best.n} sits ${amt} model units ${dir} on screen than in A.`;
      }
      return `View ${v} degrees, ${S.mode === "surface" ? "surface view" : "simulated projection"}.`;
    }

    function toPx(f, pt) {
      const g = E.grid({ w: f.ov.width, h: f.ov.height });
      return g.toScreen(pt.x, pt.y);
    }
    function overlay(f) {
      const c = f.ov.getContext("2d");
      if (!c) return;
      c.clearRect(0, 0, f.ov.width, f.ov.height);
      const pose = S.poses[f.name] || {}, sc = f.ov.width / FULL.w;
      c.lineWidth = 1.5 * sc;
      if (S.ghost) {
        const L = E.landmarks({}), a = toPx(f, E.project(L["lower block centre"], S.view)), b = toPx(f, E.project(L["lower far end"], S.view));
        c.setLineDash([5 * sc, 4 * sc]); c.strokeStyle = "rgba(127,211,204,.85)";
        c.beginPath(); c.moveTo(a.px, a.py); c.lineTo(b.px, b.py); c.stroke(); c.setLineDash([]);
      }
      if (S.landmarks) {
        const L = E.landmarks(pose);
        for (const name of S.landmarks === true ? Object.keys(L) : S.landmarks) {
          const p = toPx(f, E.project(L[name], S.view));
          c.strokeStyle = "#eab292"; c.fillStyle = "rgba(184,92,56,.9)";
          c.beginPath(); c.arc(p.px, p.py, 4.5 * sc, 0, 7); c.fill(); c.stroke();
        }
      }
      for (const m of S.marks.filter((m) => m.model === f.name)) {
        const p = toPx(f, m.at);
        c.strokeStyle = "#eab292"; c.beginPath(); c.arc(p.px, p.py, 7 * sc, 0, 7); c.stroke();
      }
      const M = S.measure;
      if (M && M.model === f.name) {
        const pts = M.points.map((p) => toPx(f, p));
        c.strokeStyle = "#ffd27a"; c.fillStyle = "#ffd27a"; c.lineWidth = 2 * sc;
        for (let i = 0; i + 1 < pts.length; i += 2) { c.beginPath(); c.moveTo(pts[i].px, pts[i].py); c.lineTo(pts[i + 1].px, pts[i + 1].py); c.stroke(); }
        pts.forEach((p, i) => { c.beginPath(); c.arc(p.px, p.py, (i === M.active ? 6 : 4) * sc, 0, 7); i === M.active ? c.stroke() : c.fill(); });
        if (M.cursor && M.keyboard) { const p = toPx(f, M.cursor); c.strokeStyle = "#9ec1ff"; c.beginPath(); c.moveTo(p.px - 9 * sc, p.py); c.lineTo(p.px + 9 * sc, p.py); c.moveTo(p.px, p.py - 9 * sc); c.lineTo(p.px, p.py + 9 * sc); c.stroke(); }
      }
    }

    function schedule(quality) {
      if (pending) return;
      pending = (root.requestAnimationFrame || setTimeout)(() => {
        pending = 0; draw(quality);
        clearTimeout(refineTimer);
        if (quality === "quick") refineTimer = setTimeout(() => draw("full"), 140);
      });
    }

    // ---- measuring: points live in projection-plane model units --------------------------------------------------
    function planePoint(f, clientX, clientY) {
      const rect = f.ov.getBoundingClientRect();
      const g = E.grid({ w: rect.width, h: rect.height });
      return g.fromScreen(clientX - rect.left, clientY - rect.top);
    }
    function emit() { if (S.onMeasure) S.onMeasure(readMeasure()); overlay(figs.find((f) => f.name === S.measure.model)); }
    function readMeasure() {
      const M = S.measure; if (!M) return null;
      const lines = [];
      for (let i = 0; i + 1 < M.points.length; i += 2) lines.push([M.points[i], M.points[i + 1]]);
      const out = { tool: M.tool, model: M.model, lines: lines.map((l) => E.measureLine(l[0], l[1])), points: M.points.slice() };
      if (M.tool === "angle" && lines.length === 2) out.angle = E.angleBetween(lines[0], lines[1]);
      return out;
    }
    const capacity = () => (S.measure.tool === "angle" ? 4 : 2);
    function addPoint(pt) {
      const M = S.measure;
      if (M.points.length >= capacity()) return;
      M.points.push(pt); M.active = M.points.length - 1; emit();
    }
    function nearest(pt) {
      const M = S.measure; let best = -1, d = 0.35;
      M.points.forEach((p, i) => { const k = Math.hypot(p.x - pt.x, p.y - pt.y); if (k < d) { d = k; best = i; } });
      return best;
    }
    for (const f of figs) {
      let drag = -1;
      f.ov.addEventListener("pointerdown", (ev) => {
        const M = S.measure; if (!M || M.model !== f.name) return;
        ev.preventDefault();
        const pt = planePoint(f, ev.clientX, ev.clientY), i = nearest(pt);
        M.keyboard = false;
        if (i >= 0) { drag = i; M.active = i; f.ov.setPointerCapture && f.ov.setPointerCapture(ev.pointerId); emit(); }
        else addPoint(pt);
      });
      f.ov.addEventListener("pointermove", (ev) => { if (drag < 0) return; S.measure.points[drag] = planePoint(f, ev.clientX, ev.clientY); emit(); });
      const stop = () => { drag = -1; };
      f.ov.addEventListener("pointerup", stop); f.ov.addEventListener("pointercancel", stop);
      f.frame.addEventListener("keydown", (ev) => {
        const M = S.measure; if (!M || M.model !== f.name) return;
        const step = ev.shiftKey ? 0.01 : ev.ctrlKey || ev.metaKey || ev.altKey ? 0.5 : 0.05, moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
        M.keyboard = true;
        if (!M.cursor) M.cursor = { x: 0, y: 0 };
        if (moves[ev.key]) {
          ev.preventDefault();
          const target = M.adjusting && M.active >= 0 ? M.points[M.active] : M.cursor;
          target.x += moves[ev.key][0]; target.y += moves[ev.key][1];
          if (M.adjusting) M.cursor = { x: target.x, y: target.y };
          emit();
        } else if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          if (M.adjusting) M.adjusting = false; else addPoint({ x: M.cursor.x, y: M.cursor.y });
          emit();
        } else if (ev.key === "Tab" && M.points.length && ev.altKey) {
          ev.preventDefault();
        } else if (ev.key === "n" || ev.key === "N") {
          if (!M.points.length) return;
          M.active = (M.active + 1) % M.points.length; M.adjusting = true; M.cursor = Object.assign({}, M.points[M.active]); emit();
        } else if (ev.key === "Delete" || ev.key === "Backspace") {
          ev.preventDefault(); M.points.length = 0; M.active = -1; M.adjusting = false; emit();
        } else if (ev.key === "Escape") { M.adjusting = false; emit(); }
      });
    }

    const api = {
      figs,
      state: S,
      set(patch, quality) { Object.assign(S, patch); schedule(quality || "full"); return api; },
      render(quality) { draw(quality || "full"); return api; },
      // turn both models together to a view; animated unless the learner prefers reduced motion
      turnTo(view, done) {
        cancelAnimationFrame && tween && cancelAnimationFrame(tween);
        const from = S.view, to = view;
        if (reduce() || !root.requestAnimationFrame || Math.abs(to - from) < 1) { S.view = to; draw("full"); done && done(); return; }
        let t0 = null; const dur = 520;
        const stepFn = (now) => {
          if (t0 == null) t0 = now; // start from the first frame's own clock, so the view never swings backwards
          const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
          S.view = from + (to - from) * e;
          if (k < 1) { draw("quick"); tween = requestAnimationFrame(stepFn); } else { S.view = to; draw("full"); tween = 0; done && done(); }
        };
        tween = requestAnimationFrame(stepFn);
      },
      startMeasure(model, tool) {
        S.measure = { model, tool, points: [], active: -1, cursor: { x: 0, y: 0 }, keyboard: false, adjusting: false };
        for (const f of figs) { f.frame.tabIndex = f.name === model ? 0 : -1; f.frame.classList.toggle("px-measuring", f.name === model); f.frame.setAttribute("aria-label", f.name === model ? "Measuring: arrow keys move the cross, Enter places a point, N picks a placed point to adjust, Delete clears" : ""); f.frame.setAttribute("role", f.name === model ? "application" : "presentation"); }
        overlay(figs.find((f) => f.name === model));
        return api;
      },
      stopMeasure() { S.measure = null; for (const f of figs) { f.frame.removeAttribute("tabindex"); f.frame.classList.remove("px-measuring"); f.frame.removeAttribute("aria-label"); f.frame.removeAttribute("role"); overlay(f); } return api; },
      clearMeasure() { if (S.measure) { S.measure.points.length = 0; S.measure.active = -1; emit(); } return api; },
      readMeasure,
      describe,
    };
    if (root.ResizeObserver) new ResizeObserver(() => figs.forEach(overlay)).observe(host);
    return api;
  }

  P.stage = { create, FULL, QUICK, fmt };
})(typeof self !== "undefined" ? self : this);
