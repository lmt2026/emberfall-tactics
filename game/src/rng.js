// rng.js — seeded pseudo-random generator (mulberry32) so every battle,
// damage roll and screenshot staging is reproducible from a seed.
(function () {
  'use strict';

  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return {
      next: function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      int: function (lo, hi) { // inclusive
        return lo + Math.floor(this.next() * (hi - lo + 1));
      },
      pick: function (arr) {
        return arr[Math.floor(this.next() * arr.length)];
      }
    };
  }

  window.Tactics = window.Tactics || {};
  window.Tactics.makeRng = makeRng;
})();
