// A small DOM for exercising PARALLAX's pages under Node without a browser or any package.
// It parses the page's HTML, runs its own scripts in a VM, and supports the parts of the DOM the app uses:
// elements, attributes, text, events with bubbling, simple selectors, forms (radio, checkbox, range, select),
// details, and a canvas that keeps the last image drawn (so the walk can save real screenshots of each canvas).
// It does not lay out, style or paint pages: layout at 360, 768 and 1440 px still needs a real browser.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { join, dirname } from "node:path";

const VOID = new Set(["meta", "link", "input", "br", "img", "hr", "source", "area", "base", "col", "embed", "wbr"]);
const RAW = new Set(["script", "style"]);
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", nbsp: "\u00a0", minus: "−", middot: "·", ndash: "–", mdash: "—", deg: "°" };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));

class Ev { constructor(type, init = {}) { Object.assign(this, { type, bubbles: init.bubbles ?? true, defaultPrevented: false, _stop: false }, init); } preventDefault() { this.defaultPrevented = true; } stopPropagation() { this._stop = true; } }

class Node {
  constructor(doc) { this.ownerDocument = doc; this.childNodes = []; this.parentNode = null; this._l = {}; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  append(...ns) { for (let n of ns) { if (typeof n === "string") n = this.ownerDocument.createTextNode(n); if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.childNodes.push(n); } }
  appendChild(n) { this.append(n); return n; }
  insertBefore(n, ref) { if (!ref) return this.appendChild(n); if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.childNodes.splice(this.childNodes.indexOf(ref), 0, n); return n; }
  removeChild(n) { const i = this.childNodes.indexOf(n); if (i >= 0) this.childNodes.splice(i, 1); n.parentNode = null; return n; }
  addEventListener(t, f) { (this._l[t] ||= []).push(f); }
  removeEventListener(t, f) { this._l[t] = (this._l[t] || []).filter((x) => x !== f); }
  dispatchEvent(e) {
    e.target ||= this;
    let n = this;
    while (n) { e.currentTarget = n; for (const f of [...(n._l[e.type] || [])]) f.call(n, e); if (!e.bubbles || e._stop) break; n = n.parentNode || (n === n.ownerDocument ? n.ownerDocument.defaultView : null); if (n && n._isWindow) { for (const f of [...(n._l[e.type] || [])]) f.call(n, e); break; } }
    return !e.defaultPrevented;
  }
  get textContent() { return this.nodeType === 3 ? this.data : this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(v) { if (this.nodeType === 3) { this.data = String(v); return; } for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; if (v !== "" && v != null) this.append(String(v)); }
}
class Text extends Node { constructor(doc, data) { super(doc); this.nodeType = 3; this.data = data; } }

class Element extends Node {
  constructor(doc, tag) { super(doc); this.nodeType = 1; this.tagName = tag.toUpperCase(); this.localName = tag; this.attrs = new Map(); this.style = {}; this._checked = false; this._value = null; this.open = false; }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === "checked") this._checked = true; if (k === "open") this.open = true; }
  removeAttribute(k) { this.attrs.delete(k); if (k === "open") this.open = false; }
  hasAttribute(k) { return this.attrs.has(k); }
  toggleAttribute(k, f) { const on = f ?? !this.attrs.has(k); on ? this.setAttribute(k, "") : this.removeAttribute(k); return on; }
  get id() { return this.getAttribute("id") || ""; } set id(v) { this.setAttribute("id", v); }
  get className() { return this.getAttribute("class") || ""; } set className(v) { this.setAttribute("class", v); }
  get classList() { const el = this; const get = () => el.className.split(/\s+/).filter(Boolean); return {
    contains: (c) => get().includes(c), add: (...c) => el.className = [...new Set([...get(), ...c])].join(" "), remove: (...c) => el.className = get().filter((x) => !c.includes(x)).join(" "),
    toggle: (c, f) => { const on = f ?? !get().includes(c); on ? el.classList.add(c) : el.classList.remove(c); return on; } }; }
  get dataset() { const o = {}; for (const [k, v] of this.attrs) if (k.startsWith("data-")) o[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v; return o; }
  get hidden() { return this.attrs.has("hidden"); } set hidden(v) { v ? this.setAttribute("hidden", "") : this.removeAttribute("hidden"); }
  get disabled() { return this.attrs.has("disabled"); } set disabled(v) { v ? this.setAttribute("disabled", "") : this.removeAttribute("disabled"); }
  get type() { return (this.getAttribute("type") || (this.localName === "button" ? "submit" : "text")).toLowerCase(); } set type(v) { this.setAttribute("type", v); }
  get name() { return this.getAttribute("name") || ""; }
  get href() { return this.getAttribute("href") || ""; }
  get checked() { return this._checked; } set checked(v) { this._checked = !!v; if (v && this.type === "radio") for (const o of this.ownerDocument.querySelectorAll(`input[name="${this.name}"]`)) if (o !== this) o._checked = false; }
  get value() {
    if (this.localName === "select") { const o = this.querySelectorAll("option"); const s = o.find((x) => x._selected) || o[0]; return s ? s.value : ""; }
    if (this.localName === "option") return this.getAttribute("value") ?? this.textContent;
    if (this.localName === "output") return this.textContent;
    return this._value ?? this.getAttribute("value") ?? (this.type === "checkbox" || this.type === "radio" ? "on" : "");
  }
  set value(v) {
    if (this.localName === "select") { for (const o of this.querySelectorAll("option")) o._selected = String(o.value) === String(v); return; }
    if (this.localName === "option") { this.setAttribute("value", v); return; }
    if (this.type === "range") { const mn = +(this.getAttribute("min") ?? this.min ?? 0), mx = +(this.getAttribute("max") ?? this.max ?? 100); v = Math.max(mn, Math.min(mx, +v)); }
    this._value = String(v);
  }
  set min(v) { this.setAttribute("min", v); } get min() { return this.getAttribute("min"); }
  set max(v) { this.setAttribute("max", v); } get max() { return this.getAttribute("max"); }
  set step(v) { this.setAttribute("step", v); } get step() { return this.getAttribute("step"); }
  get tabIndex() { return +(this.getAttribute("tabindex") ?? -1); } set tabIndex(v) { this.setAttribute("tabindex", v); }
  set onclick(f) { this.addEventListener("click", f); } set onchange(f) { this.addEventListener("change", f); } set oninput(f) { this.addEventListener("input", f); }
  focus() { this.ownerDocument.activeElement = this; }
  click() {
    if (this.disabled) return;
    const ok = this.dispatchEvent(new Ev("click"));
    if (!ok) return;
    if (this.localName === "label") { const i = this.querySelector("input"); if (i) i.click(); return; }
    if (this.localName === "input" && (this.type === "radio" || this.type === "checkbox")) { this.checked = this.type === "radio" ? true : !this.checked; this.dispatchEvent(new Ev("input")); this.dispatchEvent(new Ev("change")); }
    if (this.localName === "summary" && this.parentNode?.localName === "details") this.parentNode.open = !this.parentNode.open;
  }
  closest(sel) { let n = this; while (n && n.nodeType === 1) { if (matches(n, sel)) return n; n = n.parentNode; } return null; }
  matches(sel) { return matches(this, sel); }
  querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.children) { if (sel.split(",").some((s) => matches(c, s.trim(), this))) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this._w ?? 220, height: this._h ?? 364, right: this._w ?? 220, bottom: this._h ?? 364 }; }
  setPointerCapture() {} releasePointerCapture() {}
  getContext(kind) {
    if (this.localName !== "canvas" || kind !== "2d") return null;
    const el = this;
    return this._ctx ||= { putImageData(img) { el._image = img; el.ownerDocument._draws++; }, clearRect() { el._ov = []; }, beginPath() {}, moveTo() {}, lineTo() {}, stroke() { (el._ov ||= []).push("stroke"); }, fill() { (el._ov ||= []).push("fill"); }, arc() {}, setLineDash() {} };
  }
  get width() { return +(this.getAttribute("width") ?? 300); } set width(v) { this.setAttribute("width", v); }
  get height() { return +(this.getAttribute("height") ?? 150); } set height(v) { this.setAttribute("height", v); }
  get innerText() { return this.textContent; }
}

// selectors: compound parts (tag, #id, .class, [attr], [attr="v"], :not(...) is not supported) joined by spaces
function matchCompound(el, c) {
  const m = c.match(/^([a-z0-9*]+)?((?:[#.][\w-]+|\[[^\]]+\])*)$/i);
  if (!m) throw new Error("selector not supported: " + c);
  if (m[1] && m[1] !== "*" && el.localName !== m[1].toLowerCase()) return false;
  for (const part of m[2].match(/[#.][\w-]+|\[[^\]]+\]/g) || []) {
    if (part[0] === "#" && el.id !== part.slice(1)) return false;
    if (part[0] === "." && !el.classList.contains(part.slice(1))) return false;
    if (part[0] === "[") { const a = part.slice(1, -1).match(/^([\w-]+)(?:="?([^"]*)"?)?$/); if (!el.hasAttribute(a[1])) return false; if (a[2] != null && el.getAttribute(a[1]) !== a[2]) return false; }
  }
  return true;
}
function matches(el, sel, scope) {
  const parts = sel.trim().split(/\s+/);
  if (!matchCompound(el, parts.pop())) return false;
  let n = el.parentNode;
  while (parts.length) { const p = parts[parts.length - 1]; while (n && n.nodeType === 1 && !matchCompound(n, p)) n = n.parentNode; if (!n || n.nodeType !== 1) return false; parts.pop(); n = n.parentNode; }
  return true;
}

class Document extends Node {
  constructor() { super(null); this.ownerDocument = this; this.nodeType = 9; this.readyState = "loading"; this._draws = 0; this.activeElement = null; }
  createElement(t) { return new Element(this, t.toLowerCase()); }
  createTextNode(t) { return new Text(this, t); }
  get documentElement() { return this.children[0]; }
  get body() { return this.querySelector("body"); }
  querySelectorAll(sel) { return Element.prototype.querySelectorAll.call(this, sel); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getElementById(id) { return this.querySelector("#" + id); }
}

export function parse(html, doc = new Document()) {
  const stack = [doc]; let i = 0;
  const top = () => stack[stack.length - 1];
  while (i < html.length) {
    if (html.startsWith("<!--", i)) { i = html.indexOf("-->", i) + 3; continue; }
    if (html.startsWith("<!", i)) { i = html.indexOf(">", i) + 1; continue; }
    if (html[i] === "<" && html[i + 1] === "/") { const j = html.indexOf(">", i); const t = html.slice(i + 2, j).trim().toLowerCase(); while (stack.length > 1 && top().localName !== t) stack.pop(); if (stack.length > 1) stack.pop(); i = j + 1; continue; }
    if (html[i] === "<" && /[a-z]/i.test(html[i + 1])) {
      const m = html.slice(i).match(/^<([a-z0-9-]+)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/i);
      const el = doc.createElement(m[1]);
      for (const a of m[2].matchAll(/([^\s=>\/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) el.setAttribute(a[1].toLowerCase(), decode(a[3] ?? a[4] ?? a[5] ?? ""));
      top().append(el); i += m[0].length;
      if (RAW.has(el.localName)) { const j = html.indexOf(`</${el.localName}>`, i); el._raw = html.slice(i, j); el.append(html.slice(i, j)); i = j + el.localName.length + 3; continue; }
      if (el.localName === "option" && el.hasAttribute("selected")) el._selected = true;
      if (!VOID.has(el.localName) && !m[3]) stack.push(el);
      continue;
    }
    const j = html.indexOf("<", i + 1); const end = j < 0 ? html.length : j;
    const text = html.slice(i, end); if (text) top().append(doc.createTextNode(decode(text)));
    i = end;
  }
  return doc;
}

// Load a page from the repository and run its scripts in order.
export function load(root, page, { search = "", hash = "", reducedMotion = true } = {}) {
  const html = readFileSync(join(root, page), "utf8");
  const doc = parse(html);
  const errors = [];
  const timers = [];
  const win = { _isWindow: true, _l: {}, document: doc, console: { log() {}, warn: (...a) => errors.push("warn: " + a.join(" ")), error: (...a) => errors.push("error: " + a.join(" ")) } };
  win.addEventListener = (t, f) => (win._l[t] ||= []).push(f);
  win.removeEventListener = () => {};
  win.dispatchEvent = (e) => { for (const f of win._l[e.type] || []) f(e); };
  const href = "https://preview.invalid/" + page.replace(/index\.html$/, "") + search + hash;
  win.location = { search, hash, href, pathname: "/" + page.replace(/index\.html$/, "") };
  win.URLSearchParams = URLSearchParams; win.URL = URL; win.Math = Math; win.JSON = JSON; win.Object = Object; win.Array = Array; win.Number = Number; win.String = String; win.Map = Map; win.Set = Set;
  win.ImageData = class { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };
  win.matchMedia = (q) => ({ matches: /reduce/.test(q) ? reducedMotion : false, addEventListener() {} });
  // like a real browser, a frame's timestamp is when the frame began, which can be earlier than performance.now()
  let clock = performance.now() - 120;
  win.requestAnimationFrame = (f) => { timers.push(() => f((clock += 16))); return timers.length; };
  win.cancelAnimationFrame = () => {};
  win.setTimeout = (f) => { timers.push(f); return timers.length; }; win.clearTimeout = () => {};
  win.performance = performance; win.scrollTo = () => {}; win.print = () => { win._printed = (win._printed || 0) + 1; };
  win.navigator = { clipboard: { writeText: (t) => { win._clipboard = t; return Promise.resolve(); } } };
  win.fetch = () => { errors.push("network: fetch called"); return Promise.reject(new Error("blocked")); };
  win.XMLHttpRequest = function () { errors.push("network: XMLHttpRequest"); };
  win.localStorage = new Proxy({}, { get() { errors.push("storage: localStorage touched"); return () => null; } });
  win.sessionStorage = win.localStorage;
  win.self = win; win.window = win; doc.defaultView = win;
  const ctx = vm.createContext(win);
  for (const s of doc.querySelectorAll("script")) {
    const src = s.getAttribute("src");
    if (!src) continue;
    const file = join(root, dirname(page), src);
    try { vm.runInContext(readFileSync(file, "utf8"), ctx, { filename: file }); } catch (e) { errors.push(`script ${src}: ${e.stack || e}`); }
  }
  doc.readyState = "complete";
  doc.dispatchEvent(new Ev("DOMContentLoaded"));
  const flush = (n = 50) => { for (let k = 0; k < n && timers.length; k++) { const batch = timers.splice(0); for (const f of batch) { try { f(); } catch (e) { errors.push("timer: " + (e.stack || e)); } } } };
  flush();
  return { win, doc, errors, flush, Ev };
}
export { Ev };
