// main.js — game flow and input: select → move → attack/heal/wait,
// enemy phase animation, HUD/panel updates, map progression, and the
// deterministic ?stage= scenes used for screenshots and tests.
(function () {
  'use strict';
  var T = window.Tactics;
  var E = T.engine;

  var canvas, ctx;
  var state = null;
  var ui = {
    ctx: null, selected: null, moveTiles: null, attackTiles: null,
    healTiles: null, targets: null, path: null, cursor: null,
    floaters: [], anim: null
  };
  var mode = 'idle'; // idle | moved (awaiting attack/wait) | forecast | busy | over
  var pendingMove = null; // {unit, fromX, fromY, range}
  var forecastTarget = null;
  var soundOn = true, audioCtx = null;

  function $(id) { return document.getElementById(id); }

  function beep(freq, dur, type) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* audio is decoration */ }
  }

  function banner(text, sub) {
    var b = $('banner');
    b.innerHTML = '<div class="banner-title">' + text + '</div>' +
      (sub ? '<div class="banner-sub">' + sub + '</div>' : '');
    b.classList.add('show');
    clearTimeout(banner._t);
    banner._t = setTimeout(function () { b.classList.remove('show'); }, 1500);
  }

  function refreshPanel() {
    var map = state.map;
    $('map-name').textContent = 'Map ' + (state.mapIndex + 1) + ' · ' + map.name;
    $('map-sub').textContent = map.sub + '  ·  par ' + map.par + ' turns';
    $('turn-label').textContent = 'Turn ' + state.turn;
    var phase = $('phase-label');
    if (state.phase === 'player') { phase.textContent = '⚔ Your phase'; phase.className = 'phase player'; }
    else if (state.phase === 'enemy') { phase.textContent = '☠ Enemy phase'; phase.className = 'phase enemy'; }
    else { phase.textContent = state.winner === 'player' ? '★ Victory' : '✚ Defeat'; phase.className = 'phase over'; }
    $('army-counts').innerHTML =
      '<span class="army player">Your squad ' + E.living(state, 'player').length + '</span>' +
      '<span class="army enemy">Enemy ' + E.living(state, 'enemy').length + '</span>';
    $('end-turn').disabled = state.phase !== 'player' || mode === 'busy';

    var sel = ui.selected;
    var card = $('unit-card');
    if (sel) {
      var c = T.CLASSES[sel.cls];
      var ter = E.terrainAt(state, sel.x, sel.y);
      card.innerHTML =
        '<div class="unit-head ' + sel.side + '"><span class="glyph">' + c.glyph + '</span>' +
        '<div><div class="unit-name">' + c.name + (sel.side === 'enemy' ? ' (enemy)' : '') + '</div>' +
        '<div class="unit-blurb">' + c.blurb + '</div></div></div>' +
        '<div class="stat-grid">' +
        '<span>HP <b>' + sel.hp + '/' + sel.maxHp + '</b></span>' +
        '<span>ATK <b>' + c.atk + '</b></span>' +
        '<span>DEF <b>' + c.def + '</b></span>' +
        '<span>Move <b>' + c.move + '</b></span>' +
        '<span>Range <b>' + (c.range[0] === c.range[1] ? c.range[0] : c.range[0] + '–' + c.range[1]) + '</b></span>' +
        '<span>Ground <b>' + terrainName(sel) + '</b></span>' +
        '</div>' +
        '<div class="terrain-note">' + terrainName(sel) +
        (ter.def ? ' · +' + ter.def + ' DEF' : '') +
        (ter.atk ? ' · +' + ter.atk + ' ATK' : '') +
        (ter.heal ? ' · heals ' + ter.heal + '/turn' : '') + '</div>';
    } else {
      card.innerHTML = '<div class="unit-empty">Select a golden unit.<br>' +
        'Blue tiles = move · Red tiles = attack range.<br>' +
        'Forest +2 DEF · Hill +2 ATK · Fort +3 DEF &amp; heals.</div>';
    }

    var log = $('log');
    log.innerHTML = state.log.slice(-6).map(function (l) {
      return '<div>' + l + '</div>';
    }).join('');
    log.scrollTop = log.scrollHeight;
  }
  function terrainName(u) {
    return { '.': 'Plain', 'F': 'Forest', 'H': 'Hill', '~': 'River', '+': 'Fort' }[
      E.terrainChar(state, u.x, u.y)];
  }

  function clearSelection() {
    ui.selected = null; ui.moveTiles = null; ui.attackTiles = null;
    ui.healTiles = null; ui.targets = null; ui.path = null;
    pendingMove = null; forecastTarget = null;
    $('forecast').classList.remove('show');
    $('wait-btn').classList.remove('show');
    if (mode !== 'busy' && mode !== 'over') mode = 'idle';
  }

  function select(unit) {
    clearSelection();
    ui.selected = unit;
    if (unit.side === 'player' && !unit.acted && state.phase === 'player') {
      var range = E.moveRange(state, unit);
      ui.moveTiles = range.tiles;
      ui._range = range;
      // Attack reach from every reachable tile, for planning.
      var reach = {};
      Object.keys(range.tiles).forEach(function (k) {
        var p = k.split(',');
        var at = E.attackTiles(state, unit, +p[0], +p[1]);
        Object.keys(at).forEach(function (ak) { reach[ak] = true; });
      });
      Object.keys(range.tiles).forEach(function (k) { delete reach[k]; });
      if (unit.cls === 'cleric') ui.healTiles = reach; else ui.attackTiles = reach;
    }
    beep(660, 0.06);
    refreshPanel();
  }

  function afterAction() {
    clearSelection();
    refreshPanel();
    if (state.phase === 'over') { onGameOver(); return; }
    var remaining = E.living(state, 'player').filter(function (u) { return !u.acted; });
    if (remaining.length === 0) endPlayerPhase();
  }

  function animateMove(unit, path, done) {
    if (!path.length) { done(); return; }
    mode = 'busy';
    var points = [{ x: unit.x, y: unit.y }].concat(path);
    var start = performance.now(), per = 130;
    ui.anim = { unit: unit };
    (function step(now) {
      var elapsed = Math.max(0, now - start);
      var seg = Math.min(points.length - 2, Math.floor(elapsed / per));
      var frac = Math.min(1, (elapsed - seg * per) / per);
      var a = points[seg], b = points[seg + 1];
      ui.anim.x = (a.x + (b.x - a.x) * frac) * T.TILE + T.TILE / 2;
      ui.anim.y = (a.y + (b.y - a.y) * frac) * T.TILE + T.TILE / 2;
      if (elapsed < per * (points.length - 1)) requestAnimationFrame(step);
      else { ui.anim = null; done(); }
    })(start);
  }

  function showEvents(events) {
    events.forEach(function (ev) {
      ui.floaters.push({
        x: ev.unit.x, y: ev.unit.y, born: performance.now(),
        text: ev.type === 'heal' ? '+' + ev.dmg : '-' + ev.dmg,
        color: ev.type === 'heal' ? '#7dff9a' : '#ffd34d'
      });
    });
    if (events.some(function (e) { return e.type === 'death'; })) beep(140, 0.3, 'sawtooth');
    else if (events.length) beep(220, 0.12, 'square');
  }

  function moveSelectedTo(x, y) {
    var unit = ui.selected;
    var range = ui._range;
    var path = E.pathTo(range, unit, x, y);
    pendingMove = { unit: unit, fromX: unit.x, fromY: unit.y };
    ui.moveTiles = null; ui.path = null;
    animateMove(unit, path, function () {
      unit.x = x; unit.y = y;
      mode = 'moved';
      // Who can I hit / heal from here?
      ui.targets = {};
      var foes = unit.cls === 'cleric' ? E.living(state, 'player') : E.living(state, 'enemy');
      foes.forEach(function (f) {
        var ok = unit.cls === 'cleric'
          ? (f !== unit && f.hp < f.maxHp && E.dist(unit, f) === 1)
          : E.canAttack(state, unit, f);
        if (ok) ui.targets[f.id] = true;
      });
      ui.attackTiles = unit.cls === 'cleric' ? null : E.attackTiles(state, unit);
      ui.healTiles = unit.cls === 'cleric' ? E.attackTiles(state, unit) : null;
      $('wait-btn').classList.add('show');
      refreshPanel();
    });
  }

  function showForecast(attacker, defender) {
    forecastTarget = defender;
    mode = 'forecast';
    var f = E.forecast(state, attacker, defender);
    var a = T.CLASSES[attacker.cls], d = T.CLASSES[defender.cls];
    $('forecast').innerHTML =
      '<div class="fc-title">⚔ Damage forecast</div>' +
      '<div class="fc-row"><span class="glyph">' + a.glyph + '</span> ' + a.name +
      ' <b>' + attacker.hp + ' HP</b> → deals <b class="dmg">' + f.dmg + '–' + (f.dmg + 2) + '</b>' +
      (f.lethal ? ' <span class="lethal">LETHAL</span>' : '') + '</div>' +
      '<div class="fc-row"><span class="glyph">' + d.glyph + '</span> ' + d.name +
      ' <b>' + defender.hp + ' HP</b>' +
      (f.counter ? ' → counters <b class="dmg">' + f.counter + '–' + (f.counter + 1) + '</b>'
                 : ' → no counter') + '</div>' +
      '<div class="fc-btns"><button id="fc-attack">Attack!</button>' +
      '<button id="fc-cancel">Back</button></div>';
    $('forecast').classList.add('show');
    $('fc-attack').onclick = function () {
      $('forecast').classList.remove('show');
      var events = E.resolveAttack(state, attacker, defender);
      showEvents(events);
      afterAction();
    };
    $('fc-cancel').onclick = function () {
      $('forecast').classList.remove('show');
      mode = 'moved'; forecastTarget = null;
    };
  }

  function endPlayerPhase() {
    if (state.phase !== 'player' || mode === 'busy') return;
    clearSelection();
    E.startPhase(state, 'enemy');
    banner('☠ Enemy phase', '');
    refreshPanel();
    mode = 'busy';
    var queue = T.ai.planPhase(state);
    setTimeout(function () { runEnemy(queue, 0); }, 650);
  }

  function runEnemy(queue, i) {
    if (state.phase === 'over') { onGameOver(); return; }
    if (i >= queue.length) {
      E.startPhase(state, 'player');
      mode = 'idle';
      banner('⚔ Turn ' + state.turn, 'Your move, Commander');
      beep(520, 0.1);
      refreshPanel();
      return;
    }
    var unit = E.byId(state, queue[i]);
    if (!unit.alive) { runEnemy(queue, i + 1); return; }
    var plan = T.ai.planUnit(state, unit);
    var path = E.pathTo(plan.range, unit, plan.x, plan.y);
    ui.selected = unit;
    animateMove(unit, path, function () {
      unit.x = plan.x; unit.y = plan.y;
      var events = [];
      if (plan.healTarget && plan.healTarget.alive) {
        events = E.resolveHeal(state, unit, plan.healTarget);
      } else if (plan.target && plan.target.alive &&
                 E.canAttack(state, unit, plan.target)) {
        events = E.resolveAttack(state, unit, plan.target);
      } else {
        unit.acted = true;
      }
      showEvents(events);
      refreshPanel();
      setTimeout(function () { runEnemy(queue, i + 1); }, events.length ? 520 : 240);
    });
  }

  function onGameOver() {
    mode = 'over';
    clearSelection();
    var win = state.winner === 'player';
    var stars = E.stars(state);
    banner(win ? '★ Victory!' : '✚ Defeat',
      win ? '★'.repeat(stars) + '☆'.repeat(3 - stars) + '  ·  ' + state.turn + ' turns (par ' + state.map.par + ')'
          : 'The squad has fallen on turn ' + state.turn);
    beep(win ? 880 : 180, 0.4, 'triangle');
    $('next-map').classList.toggle('show', win && state.mapIndex < T.MAPS.length - 1);
    refreshPanel();
  }

  function startBattle(mapIndex, seed) {
    state = E.newBattle(mapIndex, seed);
    mode = 'idle';
    clearSelection();
    ui.floaters = [];
    $('next-map').classList.remove('show');
    banner('⚔ ' + state.map.name, state.map.sub);
    refreshPanel();
  }

  function tileFromEvent(ev) {
    var rect = canvas.getBoundingClientRect();
    var x = Math.floor((ev.clientX - rect.left) / rect.width * T.W);
    var y = Math.floor((ev.clientY - rect.top) / rect.height * T.H);
    if (x < 0 || y < 0 || x >= T.W || y >= T.H) return null;
    return { x: x, y: y };
  }

  function onTap(tile) {
    if (!tile || mode === 'busy' || mode === 'over' || state.phase !== 'player') return;
    var clicked = E.unitAt(state, tile.x, tile.y);

    if (mode === 'forecast') return; // use the forecast buttons

    if (mode === 'moved' && ui.selected) {
      if (clicked && ui.targets && ui.targets[clicked.id]) {
        if (ui.selected.cls === 'cleric') {
          showEvents(E.resolveHeal(state, ui.selected, clicked));
          afterAction();
        } else {
          showForecast(ui.selected, clicked);
        }
        return;
      }
      if (clicked === ui.selected) { waitSelected(); return; }
      return;
    }

    // idle
    if (ui.selected && ui.moveTiles && ui.moveTiles[E.key(tile.x, tile.y)] !== undefined &&
        (!clicked || clicked === ui.selected)) {
      moveSelectedTo(tile.x, tile.y);
      return;
    }
    if (clicked) { select(clicked); return; }
    clearSelection(); refreshPanel();
  }

  function waitSelected() {
    if (!ui.selected) return;
    ui.selected.acted = true;
    beep(440, 0.07);
    afterAction();
  }

  function undoMove() {
    if (mode !== 'moved' || !pendingMove) return;
    pendingMove.unit.x = pendingMove.fromX;
    pendingMove.unit.y = pendingMove.fromY;
    var unit = pendingMove.unit;
    select(unit);
  }

  // ---- deterministic staging for screenshots / tests -------------------
  function stage(name) {
    startBattle(0, 20261214);
    if (name !== 'victory') $('banner').classList.remove('show');
    var byCls = function (side, cls) {
      return state.units.filter(function (u) { return u.side === side && u.cls === cls; })[0];
    };
    // Mid-battle wear and tear.
    byCls('enemy', 'knight').hp = 17;
    byCls('player', 'knight').hp = 21;
    byCls('enemy', 'cavalry').hp = 12;
    state.turn = 3;
    state.log = ['Turn 3 — your move, Commander.',
      'Archer hits Knight for 6.', 'Cavalry hits Cavalry for 8.'];

    if (name === 'cover' || name === 'battle') {
      var archer = byCls('player', 'archer');
      archer.x = 4; archer.y = 3; // on the fort bridge approach
      select(archer);
      ui.cursor = { x: 8, y: 4 };
      if (name === 'cover') {
        $('title-card').classList.add('show');
      }
    } else if (name === 'forecast') {
      var mage = byCls('player', 'mage');
      var foe = byCls('enemy', 'knight');
      mage.x = 6; mage.y = 4; foe.x = 8; foe.y = 4; foe.hp = 11;
      select(mage);
      pendingMove = { unit: mage, fromX: 6, fromY: 4 };
      mode = 'moved';
      ui.moveTiles = null;
      ui.attackTiles = E.attackTiles(state, mage);
      ui.targets = {}; ui.targets[foe.id] = true;
      showForecast(mage, foe);
    } else if (name === 'victory') {
      state.units.forEach(function (u) { if (u.side === 'enemy') { u.alive = false; u.hp = 0; } });
      state.turn = 5;
      E.checkEnd(state);
      onGameOver();
    }
    refreshPanel();
  }

  function loop(t) {
    if (state) {
      T.render.draw(state, ui, t);
      if (ui.anim && ui.anim.x !== undefined) {
        T.render.drawUnit(ctx, ui.anim.unit, t,
          { animX: ui.anim.x, animY: ui.anim.y, forceColor: true });
      }
    }
    requestAnimationFrame(loop);
  }

  function init() {
    canvas = $('board');
    ctx = canvas.getContext('2d');
    ui.ctx = ctx;
    canvas.width = T.W * T.TILE;
    canvas.height = T.H * T.TILE;

    canvas.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      onTap(tileFromEvent(ev));
    });
    canvas.addEventListener('pointermove', function (ev) {
      var tile = tileFromEvent(ev);
      ui.cursor = tile;
      if (mode === 'idle' && ui.selected && ui._range && tile &&
          ui.moveTiles && ui.moveTiles[E.key(tile.x, tile.y)] !== undefined) {
        ui.path = E.pathTo(ui._range, ui.selected, tile.x, tile.y);
      } else if (mode === 'idle') ui.path = null;
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        if (mode === 'forecast' && forecastTarget) $('fc-attack').click();
        else if (state.phase === 'player' && mode !== 'busy') endPlayerPhase();
      } else if (ev.key === 'Escape') {
        if (mode === 'moved') undoMove();
        else { clearSelection(); refreshPanel(); }
      } else if (ev.key === 'Tab') {
        ev.preventDefault();
        var ready = E.living(state, 'player').filter(function (u) { return !u.acted; });
        if (ready.length && mode === 'idle') select(ready[0]);
      }
    });

    $('end-turn').onclick = endPlayerPhase;
    $('wait-btn').onclick = waitSelected;
    $('undo-btn').onclick = undoMove;
    $('restart').onclick = function () { startBattle(state.mapIndex, (Math.random() * 1e9) | 0); };
    $('next-map').onclick = function () {
      startBattle(Math.min(T.MAPS.length - 1, state.mapIndex + 1), (Math.random() * 1e9) | 0);
    };
    $('sound').onclick = function () {
      soundOn = !soundOn;
      $('sound').textContent = soundOn ? '🔊 Sound on' : '🔇 Muted';
    };
    document.querySelectorAll('.map-btn').forEach(function (btn) {
      btn.onclick = function () {
        startBattle(+btn.getAttribute('data-map'), (Math.random() * 1e9) | 0);
      };
    });
    $('title-start').onclick = function () {
      $('title-card').classList.remove('show');
      startBattle(0, (Math.random() * 1e9) | 0);
    };

    var params = new URLSearchParams(location.search);
    if (params.get('stage')) stage(params.get('stage'));
    else {
      startBattle(0, 20261214);
      $('title-card').classList.add('show');
    }
    requestAnimationFrame(loop);
  }

  // Test hooks (headless checks drive the real UI state).
  window.__game = {
    get state() { return state; },
    get mode() { return mode; },
    select: select, tap: onTap, endTurn: endPlayerPhase,
    startBattle: startBattle, stage: stage
  };

  document.addEventListener('DOMContentLoaded', init);
})();
