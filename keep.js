// OrthoSG opt-in "keep my progress on this device" (calculators, Draw the line, SCFE pinning; the Arcade uses the same switch).
// Off by default. Nothing is written until the learner ticks the box; unticking deletes everything kept.
// Kept data stays in this browser's localStorage and is never sent anywhere.
(function () {
  var FLAG = 'orthosg-keep', PRE = 'orthosg-kept-', VISIT = 'orthosg-visit-';
  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  function on() { var s = ls(); try { return !!s && s.getItem(FLAG) === '1'; } catch (e) { return false; } }
  function load(key) { if (!on()) return null; try { return JSON.parse(ls().getItem(PRE + key)); } catch (e) { return null; } }
  function save(key, value) { if (!on()) return; try { ls().setItem(PRE + key, JSON.stringify(value)); } catch (e) {} }
  function set(v) {
    var s = ls(); if (!s) return;
    try {
      if (v) { s.setItem(FLAG, '1'); return; }
      s.removeItem(FLAG);
      var drop = [];
      for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && (k.indexOf(PRE) === 0 || k.indexOf(VISIT) === 0)) drop.push(k); }
      drop.forEach(function (k) { s.removeItem(k); });
    } catch (e) {}
  }
  // A labelled checkbox; onChange(isOn) runs after the switch changes, so the page can save its current state.
  function toggle(host, onChange) {
    if (!host || !ls()) return null;
    var p = document.createElement('p'); p.className = 'osg-keep';
    var label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox'; box.checked = on();
    label.append(box, ' Keep my progress on this device (stored only in this browser; untick to forget it)');
    p.append(label); host.append(p);
    box.addEventListener('change', function () { set(box.checked); if (onChange) onChange(box.checked); });
    return box;
  }
  window.OSGKeep = { on: on, load: load, save: save, set: set, toggle: toggle };
})();
