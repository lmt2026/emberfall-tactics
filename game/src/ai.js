// ai.js — enemy commander. For each enemy unit it scores every reachable
// tile: prefer tiles that can attack (lethal > most damage > weakest target),
// reward defensive terrain, otherwise advance toward the nearest foe.
// Clerics hang back and heal the most wounded ally in reach.
(function () {
  'use strict';
  var T = window.Tactics;
  var E = T.engine;

  function planUnit(state, unit) {
    var range = E.moveRange(state, unit);
    var foes = E.living(state, 'player');
    var allies = E.living(state, 'enemy');
    var best = null;

    Object.keys(range.tiles).forEach(function (k) {
      var p = k.split(','), x = +p[0], y = +p[1];
      var ter = E.terrainAt(state, x, y);
      var score = ter.def * 1.5 + ter.atk;
      var target = null, healTarget = null;

      if (unit.cls === 'cleric') {
        allies.forEach(function (a) {
          if (a !== unit && a.hp < a.maxHp && E.dist({ x: x, y: y }, a) === 1) {
            var gain = Math.min(9, a.maxHp - a.hp);
            if (gain * 4 > score) { score = gain * 4; healTarget = a; }
          }
        });
        // Stay behind the line: penalize closeness to foes.
        var nearest = Math.min.apply(null, foes.map(function (f) {
          return E.dist({ x: x, y: y }, f);
        }));
        score += Math.min(nearest, 5);
      } else {
        foes.forEach(function (f) {
          if (E.canAttack(state, unit, f, x, y)) {
            var fc = E.forecast(state, unit, f, x, y);
            var s = 100 + fc.dmg * 3 - fc.counter * 2 + (fc.lethal ? 80 : 0) +
                    (f.maxHp - f.hp); // finish wounded units
            if (s > score) { score = s; target = f; }
          }
        });
        if (!target) {
          var nd = Math.min.apply(null, foes.map(function (f) {
            return E.dist({ x: x, y: y }, f);
          }));
          score += 40 - nd * 4; // advance
        }
      }
      if (!best || score > best.score) {
        best = { x: x, y: y, score: score, target: target, healTarget: healTarget, range: range };
      }
    });
    return best;
  }

  // Plan the whole enemy phase as a list of steps the UI animates in order.
  // Steps are resolved lazily by main.js so deaths mid-phase are respected.
  function planPhase(state) {
    return E.living(state, 'enemy')
      .slice()
      .sort(function (a, b) { return a.id - b.id; })
      .map(function (u) { return u.id; });
  }

  T.ai = { planUnit: planUnit, planPhase: planPhase };
})();
