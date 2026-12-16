'use strict';
// OrthoSG About page: rotatable 3D femur (Fig. 1 and Fig. 2). Plain WebGL, no library, about 7 KB.
// Progressive enhancement: the SVG drawings stay in place unless WebGL works and the model loads.
// Model: /img/about-femur.bin, built by tools/about/femur3d_build.py.
(() => {
  const figs = [...document.querySelectorAll('[data-femur3d]')];
  if (!figs.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const probe = document.createElement('canvas');
  let ok = false;
  // software-only WebGL (no GPU) keeps the drawings, to spare battery; ?3d=1 forces it for testing
  const force = /[?&]3d=1\b/.test(location.search);
  try { ok = !!probe.getContext('webgl', { failIfMajorPerformanceCaveat: !force }); } catch { ok = false; }
  if (!ok) return;

  // region ids in the model: 0 diaphysis, 1 metaphysis, 2 physis, 3 epiphysis, 4 apophysis
  const RID = { dia: 0, met: 1, phy: 2, epi: 3, apo: 4 };
  const ANCHOR = { epi: [-3.9, 10.3, 13.4], phy: [4.6, -3, 16.5], met: [28, -37.1, 2.8], apo: [46, -3.1, -3.3], dia: [35.5, -89.5, -3.1] };

  let modelP = null;
  const loadModel = () => modelP || (modelP = fetch('/img/about-femur.bin').then((r) => {
    if (!r.ok) throw new Error('model ' + r.status);
    return r.arrayBuffer();
  }).then(parse));

  function parse(buf) {
    const dv = new DataView(buf);
    if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'OSGF') throw new Error('bad model');
    const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true);
    const mn = [0, 1, 2].map((i) => dv.getFloat32(12 + 4 * i, true)), mx = [0, 1, 2].map((i) => dv.getFloat32(24 + 4 * i, true));
    let o = 36;
    const q = new Int16Array(buf.slice(o, o + nv * 6)); o += nv * 6;
    const n = new Int8Array(buf, o, nv * 3); o += nv * 3;
    const r = new Uint8Array(buf, o, nv); o += nv;
    const a = new Uint8Array(buf, o, nv); o += nv;
    const big = nv > 65535;
    if (big && o % 4) o += 4 - (o % 4);
    const idx = big ? new Uint32Array(buf.slice(o, o + ni * 4)) : new Uint16Array(buf.slice(o, o + ni * 2));
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), reg = new Float32Array(nv), ao = new Float32Array(nv);
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) {
        pos[3 * i + k] = mn[k] + (q[3 * i + k] + 32767) / 65534 * (mx[k] - mn[k]);
        nrm[3 * i + k] = n[3 * i + k] / 127;
      }
      reg[i] = r[i]; ao[i] = a[i] / 255;
    }
    const c = mn.map((v, k) => (v + mx[k]) / 2);
    const size = Math.max(...mx.map((v, k) => v - mn[k]));
    return { pos, nrm, reg, ao, idx, big, c, size };
  }

  // ---- tiny matrix helpers (column-major) ----
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
  const persp = (f, asp, n, fa) => { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]); };
  const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const scale = (s) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
  const xform = (m, p) => { const v = [0, 0, 0, 0]; for (let j = 0; j < 4; j++) v[j] = m[j] * p[0] + m[4 + j] * p[1] + m[8 + j] * p[2] + m[12 + j]; return v; };

  const VS = `attribute vec3 p;attribute vec3 n;attribute float r;attribute float o;uniform mat4 M,P;varying vec3 vn,vw;varying float vr,vo;
void main(){vec4 w=M*vec4(p,1.);vw=w.xyz;vn=mat3(M)*n;vr=r;vo=o;gl_Position=P*w;}`;
  const FS = `precision mediump float;varying vec3 vn,vw;varying float vr,vo;uniform float hl,dark;uniform vec3 bone,acc,cart,sky,gnd;
void main(){vec3 N=normalize(vn);vec3 V=normalize(-vw);
vec3 L1=normalize(vec3(-.55,.7,.55)),L2=normalize(vec3(.75,-.1,.35));
float d1=max(dot(N,L1),0.),d2=max(dot(N,L2),0.)*.28;
vec3 amb=mix(gnd,sky,N.y*.5+.5)*vo;
float sss=pow(max(dot(N,L1)*.5+.5,0.),2.)*.12;
float sp=pow(max(dot(N,normalize(L1+V)),0.),36.)*.16*vo;float rim=pow(1.-max(dot(N,V),0.),3.);
vec3 base=bone;float isPhy=step(abs(vr-2.),.5);base=mix(base,cart,isPhy);
float on=hl>-.5?step(abs(vr-hl),.5):0.;
base=mix(base,acc,on*.7);
vec3 col=base*(amb+vec3(d1*.85+d2)*mix(.55,1.,vo)+sss*vec3(1.,.8,.7))+sp;
if(hl>-.5)col=mix(col,col*.45+vec3(.04),(1.-on)*.55);
col+=rim*(dark>.5?vec3(.16,.3,.4):vec3(.06,.08,.1));
col=col/(col+vec3(.85))*(dark>.5?1.5:1.8);
gl_FragColor=vec4(pow(col,vec3(1./1.1)),1.);}`;

  function start(fig, model) {
    const holder = fig.querySelector('.ab-3d');
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    holder.prepend(cv);
    const gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) { cv.remove(); return; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
    gl.useProgram(pr);
    const buf = (data, attr, size) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = gl.getAttribLocation(pr, attr); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
    buf(model.pos, 'p', 3); buf(model.nrm, 'n', 3); buf(model.reg, 'r', 1); buf(model.ao, 'o', 1);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.idx, gl.STATIC_DRAW);
    if (model.big && !gl.getExtension('OES_element_index_uint')) { cv.remove(); return; }
    const U = (k) => gl.getUniformLocation(pr, k);
    const dark = fig.dataset.femur3d === 'dark';
    gl.uniform1f(U('dark'), dark ? 1 : 0);
    gl.uniform3fv(U('bone'), [0.86, 0.82, 0.74]);
    gl.uniform3fv(U('sky'), dark ? [0.34, 0.4, 0.48] : [0.46, 0.46, 0.45]);
    gl.uniform3fv(U('gnd'), dark ? [0.1, 0.12, 0.16] : [0.2, 0.19, 0.18]);
    gl.uniform3fv(U('acc'), [0.03, 0.5, 0.47]);
    gl.uniform3fv(U('cart'), [0.62, 0.32, 0.2]);
    gl.uniform1f(U('hl'), -1);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);

    const slider = fig.querySelector('.ab-rot');
    const play = fig.querySelector('.ab-play');
    const marks = fig.querySelector('.ab-marks');
    let yaw = 0.2, pitch = 0.06, spin = false, raf = 0, last = 0, visible = true, w = 0, h = 0;

    const base = mul(scale(1.75 / model.size), trans(-model.c[0], -model.c[1], -model.c[2]));
    function matrices() {
      const M = mul(trans(0, 0, -3.1), mul(rotX(pitch), mul(rotY(yaw), base)));
      const P = persp(0.62, w / h, 0.5, 10);
      return { M, P };
    }
    function draw() {
      raf = 0;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      const W = Math.round(holder.clientWidth * dpr), Hh = Math.round(holder.clientHeight * dpr);
      if (W && Hh && (cv.width !== W || cv.height !== Hh)) { cv.width = W; cv.height = Hh; }
      w = cv.width || 1; h = cv.height || 1;
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const { M, P } = matrices();
      gl.uniformMatrix4fv(U('M'), false, M); gl.uniformMatrix4fv(U('P'), false, P);
      gl.drawElements(gl.TRIANGLES, model.idx.length, model.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
      if (marks) {
        const PM = mul(P, M);
        marks.querySelectorAll('[data-r]').forEach((m) => {
          const a = ANCHOR[m.dataset.r], v = xform(PM, a), cam = xform(M, a);
          const x = (v[0] / v[3] * 0.5 + 0.5) * 100, y = (0.5 - v[1] / v[3] * 0.5) * 100;
          const nrmFacing = cam[2] > -3.16; // crude: anchors in the nearer half of the model
          m.style.left = x + '%'; m.style.top = y + '%'; m.classList.toggle('back', !nrmFacing);
        });
      }
    }
    const req = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const sync = () => { if (slider) slider.value = String(Math.round(((yaw * 180 / Math.PI) % 360 + 360) % 360)); };

    function tick(t) {
      if (!spin || !visible || document.hidden) { last = 0; return; }
      if (last) yaw += (t - last) / 1000 * 0.16;
      last = t; sync(); draw(); requestAnimationFrame(tick);
    }
    const setSpin = (on) => {
      spin = on && !reduce;
      if (play) { play.setAttribute('aria-pressed', String(spin)); play.textContent = spin ? 'Pause rotation' : 'Rotate slowly'; }
      if (spin) requestAnimationFrame(tick);
    };

    // drag to rotate
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; cv.setPointerCapture(e.pointerId); setSpin(false); });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      yaw = drag.yaw + (e.clientX - drag.x) * 0.01;
      pitch = Math.max(-0.6, Math.min(0.6, drag.pitch + (e.clientY - drag.y) * 0.006));
      sync(); req();
    });
    const end = () => { drag = null; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    slider?.addEventListener('input', () => { setSpin(false); yaw = +slider.value * Math.PI / 180; req(); });
    play?.addEventListener('click', () => setSpin(!spin));

    new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible && spin) requestAnimationFrame(tick); }).observe(holder);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && spin) requestAnimationFrame(tick); });
    new ResizeObserver(req).observe(holder);

    // highlight hook for the ecosystem list (about.js dispatches ab-region)
    if (fig.dataset.highlight !== undefined) {
      document.addEventListener('ab-region', (e) => {
        const r = e.detail; gl.uniform1f(U('hl'), r ? RID[r] : -1);
        marks?.querySelectorAll('[data-r]').forEach((m) => m.classList.toggle('on', m.dataset.r === r));
        req();
      });
    }
    fig.classList.add('is-3d');
    if (slider) slider.closest('.ab-3d-ctl').hidden = false;
    sync(); setSpin(spin); req();
  }

  // load after the page is idle; nothing blocks first paint
  const go = () => loadModel().then((m) => figs.forEach((f) => start(f, m))).catch(() => { /* keep the drawings */ });
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 600);
})();
