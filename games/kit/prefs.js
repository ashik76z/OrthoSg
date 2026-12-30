// One optional, same-device sound preference shared by the arcade. No identifiers or scores.
(() => {
  'use strict';
  const KEY='orthosg-arcade-sound';
  const readMute=()=>{try{return window.localStorage.getItem(KEY)!=='on'}catch{return true}};
  const writeMute=muted=>{try{window.localStorage.setItem(KEY,muted?'off':'on')}catch{}};
  globalThis.OSGArcadePrefs=Object.freeze({readMute,writeMute});
})();
