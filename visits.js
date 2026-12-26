'use strict';
// Visit counts: only the page address is sent. Anything after ? or # (topics, drill or calculator settings) is removed first.
window.va = window.va || function (...a) { (window.vaq = window.vaq || []).push(a); };
window.va('beforeSend', (e) => ({ ...e, url: e.url.split(/[?#]/)[0] }));
