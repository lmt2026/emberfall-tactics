// engine.js — battle state, movement ranges (Dijkstra over terrain costs),
// combat forecast/resolution and win/lose checks. Pure logic, no drawing.
(function () {
  'use strict';
  var T = window.Tactics;

  var W = 12, H = 9;

  function key(x, y) { return x + ',' + y; }
  function inBounds(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  function makeUnit(id, side, cls, x, y) {
    var c = T.CLASSES[cls];
    return {
      id: id, side: side, cls: cls, x: x, y: y,
      hp: c.hp, maxHp: c.hp, acted: false, alive: true
    };
  }

  function newBattle(mapIndex, seed) {
    var map = T.MAPS[mapIndex];
    var units = [], id = 1;
    map.player.forEach(function (p) { units.push(makeUnit(id++, 'player', p[0], p[1], p[2])); });
    map.enemy.forEach(function (p) { units.push(makeUnit(id++, 'enemy', p[0], p[1], p[2])); });
    return {
      mapIndex: mapIndex, map: map, seed: seed,
      rng: T.makeRng(seed),
      units: units, turn: 1, phase: 'player', // 'player' | 'enemy' | 'over'
      winner: null, log: ['Turn 1 — your move, Commander.']
    };
  }

  function terrainAt(state, x, y) {
    return T.TERRAIN[state.map.rows[y].charAt(x)];
  }
  function terrainChar(state, x, y) { return state.map.rows[y].charAt(x); }

  function unitAt(state, x, y) {
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.alive && u.x === x && u.y === y) return u;
    }
    return null;
  }
  function byId(state, id) {
    for (var i = 0; i < state.units.length; i++) {
      if (state.units[i].id === id) return state.units[i];
    }
    return null;
  }
  function living(state, side) {
    return state.units.filter(function (u) { return u.alive && u.side === side; });
  }

  // Dijkstra: every tile the unit can end its move on, with the path cost.
  // Enemy-occupied tiles block; ally tiles can be passed but not stopped on.
  function moveRange(state, unit) {
    var cls = T.CLASSES[unit.cls];
    var cost = {}, prev = {}, open = [{ x: unit.x, y: unit.y, c: 0 }];
    cost[key(unit.x, unit.y)] = 0;
    while (open.length) {
      open.sort(function (a, b) { return a.c - b.c; });
      var cur = open.shift();
      if (cur.c > cost[key(cur.x, cur.y)]) continue;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < 4; i++) {
        var nx = cur.x + dirs[i][0], ny = cur.y + dirs[i][1];
        if (!inBounds(nx, ny)) continue;
        var ter = terrainAt(state, nx, ny);
        if (!ter.passable) continue;
        var occ = unitAt(state, nx, ny);
        if (occ && occ.side !== unit.side) continue;
        var nc = cur.c + ter.cost;
        if (nc > cls.move) continue;
        var k = key(nx, ny);
        if (cost[k] === undefined || nc < cost[k]) {
          cost[k] = nc; prev[k] = key(cur.x, cur.y);
          open.push({ x: nx, y: ny, c: nc });
        }
      }
    }
    var tiles = {};
    Object.keys(cost).forEach(function (k) {
      var p = k.split(','), x = +p[0], y = +p[1];
      var occ = unitAt(state, x, y);
      if (!occ || occ === unit) tiles[k] = cost[k];
    });
    return { tiles: tiles, prev: prev };
  }

  function pathTo(range, unit, x, y) {
    var path = [], k = key(x, y);
    while (k && k !== key(unit.x, unit.y)) {
      var p = k.split(',');
      path.unshift({ x: +p[0], y: +p[1] });
      k = range.prev[k];
    }
    return path;
  }

  // Tiles the unit could attack from a given position (default: where it stands).
  function attackTiles(state, unit, fromX, fromY) {
    var cls = T.CLASSES[unit.cls];
    var fx = fromX === undefined ? unit.x : fromX;
    var fy = fromY === undefined ? unit.y : fromY;
    var out = {};
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var d = Math.abs(x - fx) + Math.abs(y - fy);
      if (d >= cls.range[0] && d <= cls.range[1]) out[key(x, y)] = true;
    }
    return out;
  }

  function canAttack(state, attacker, defender, fromX, fromY) {
    var cls = T.CLASSES[attacker.cls];
    var d = Math.abs(defender.x - (fromX === undefined ? attacker.x : fromX)) +
            Math.abs(defender.y - (fromY === undefined ? attacker.y : fromY));
    return defender.alive && defender.side !== attacker.side &&
           d >= cls.range[0] && d <= cls.range[1];
  }

  // Expected damage (before the 0–2 variance roll) and counterattack.
  function forecast(state, attacker, defender, fromX, fromY) {
    var ax = fromX === undefined ? attacker.x : fromX;
    var ay = fromY === undefined ? attacker.y : fromY;
    var aCls = T.CLASSES[attacker.cls], dCls = T.CLASSES[defender.cls];
    var dmg = Math.max(1, aCls.atk + terrainAt(state, ax, ay).atk -
                          dCls.def - terrainAt(state, defender.x, defender.y).def);
    var counter = 0;
    var d = Math.abs(defender.x - ax) + Math.abs(defender.y - ay);
    if (defender.hp - dmg > 0 && d >= dCls.range[0] && d <= dCls.range[1] &&
        defender.cls !== 'cleric') {
      counter = Math.max(1, Math.floor((dCls.atk +
        terrainAt(state, defender.x, defender.y).atk -
        aCls.def - terrainAt(state, ax, ay).def) / 2));
    }
    return { dmg: dmg, counter: counter, lethal: defender.hp - dmg <= 0 };
  }

  function nameOf(u) { return T.CLASSES[u.cls].name; }

  // Resolve an attack; returns a list of events for animation/log.
  function resolveAttack(state, attacker, defender) {
    var events = [];
    var f = forecast(state, attacker, defender);
    var dmg = f.dmg + state.rng.int(0, 2);
    defender.hp -= dmg;
    events.push({ type: 'hit', unit: defender, dmg: dmg });
    state.log.push(nameOf(attacker) + ' hits ' + nameOf(defender) + ' for ' + dmg + '.');
    if (defender.hp <= 0) {
      defender.hp = 0; defender.alive = false;
      events.push({ type: 'death', unit: defender });
      state.log.push(nameOf(defender) + ' falls!');
    } else if (f.counter > 0) {
      var cdmg = f.counter + state.rng.int(0, 1);
      attacker.hp -= cdmg;
      events.push({ type: 'hit', unit: attacker, dmg: cdmg });
      state.log.push(nameOf(defender) + ' counters for ' + cdmg + '.');
      if (attacker.hp <= 0) {
        attacker.hp = 0; attacker.alive = false;
        events.push({ type: 'death', unit: attacker });
        state.log.push(nameOf(attacker) + ' falls!');
      }
    }
    attacker.acted = true;
    checkEnd(state);
    return events;
  }

  function resolveHeal(state, cleric, ally) {
    var amount = Math.min(9, ally.maxHp - ally.hp);
    ally.hp += amount;
    cleric.acted = true;
    state.log.push('Cleric heals ' + nameOf(ally) + ' for ' + amount + '.');
    return [{ type: 'heal', unit: ally, dmg: amount }];
  }

  function checkEnd(state) {
    if (state.phase === 'over') return;
    if (living(state, 'enemy').length === 0) {
      state.phase = 'over'; state.winner = 'player';
      state.log.push('Victory! The field is yours.');
    } else if (living(state, 'player').length === 0) {
      state.phase = 'over'; state.winner = 'enemy';
      state.log.push('Defeat. The squad has fallen.');
    }
  }

  function startPhase(state, side) {
    state.phase = side;
    living(state, side).forEach(function (u) {
      u.acted = false;
      var heal = terrainAt(state, u.x, u.y).heal;
      if (heal && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + heal);
        state.log.push(nameOf(u) + ' recovers ' + heal + ' HP on the fort.');
      }
    });
    if (side === 'player') {
      state.turn++;
      state.log.push('Turn ' + state.turn + ' — your move, Commander.');
    }
  }

  function stars(state) {
    if (state.winner !== 'player') return 0;
    var s = 1;
    if (state.turn <= state.map.par) s++;
    var hurt = living(state, 'player').length < state.map.player.length;
    if (state.turn <= state.map.par && !hurt) s++;
    return s;
  }

  T.W = W; T.H = H;
  T.engine = {
    newBattle: newBattle, terrainAt: terrainAt, terrainChar: terrainChar,
    unitAt: unitAt, byId: byId, living: living, moveRange: moveRange,
    pathTo: pathTo, attackTiles: attackTiles, canAttack: canAttack,
    forecast: forecast, resolveAttack: resolveAttack, resolveHeal: resolveHeal,
    checkEnd: checkEnd, startPhase: startPhase, stars: stars,
    nameOf: nameOf, dist: dist, key: key
  };
})();
