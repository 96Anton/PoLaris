/* Körs före sidan ritas: sätter samma utseende som sist så att starten aldrig blinkar vitt. Mörkt är standard. */
(function () {
  'use strict';
  let look = '';
  try {
    look = localStorage.getItem('polaris-look') || '';
  } catch (e) {
    /* lagringen är avstängd */
  }
  document.documentElement.className = /^[a-z0-9 -]{3,60}$/.test(look) ? look : 't-dark d-std';
})();
