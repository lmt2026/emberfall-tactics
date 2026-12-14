// render.js — canvas battlefield: terrain tiles, range highlights,
// unit tokens with HP bars, cursor, floating damage numbers, banners.
(function () {
  'use strict';
  var T = window.Tactics;
  var E = T.engine;

  var TILE = 68;
  var PALETTE = {
    '.': ['#7fae5a', '#74a352'],
    'F': ['#4d7c43', '#45703c'],
    'H': ['#b09a63', '#a38d58'],
    '~': ['#3d7ea6', '#357293'],
    '+': ['#9b8f7d', '#8d8170']
  };

  function drawTile(ctx, state, x, y, t) {
    var ch = E.terrainChar(state, x, y);
    var px = x * TILE, py = y * TILE;
    ctx.fillStyle = PALETTE[ch][(x + y) % 2];
    ctx.fillRect(px, py, TILE, TILE);

    if (ch === 'F') { // pine trees
      ctx.fillStyle = '#2e5a2c';
      [[18, 34], [44, 26], [32, 48]].forEach(function (o) {
        ctx.beginPath();
        ctx.moveTo(px + o[0], py + o[1] - 18);
        ctx.lineTo(px + o[0] - 10, py + o[1] + 8);
        ctx.lineTo(px + o[0] + 10, py + o[1] + 8);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#5a4230';
        ctx.fillRect(px + o[0] - 2, py + o[1] + 8, 4, 6);
        ctx.fillStyle = '#2e5a2c';
      });
    } else if (ch === 'H') { // ridge chevrons
      ctx.strokeStyle = 'rgba(90,70,35,.55)';
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      [22, 42].forEach(function (o) {
        ctx.beginPath();
        ctx.moveTo(px + 14, py + o + 10);
        ctx.lineTo(px + 34, py + o - 8);
        ctx.lineTo(px + 54, py + o + 10);
        ctx.stroke();
      });
    } else if (ch === '~') { // animated current
      ctx.strokeStyle = 'rgba(220,245,255,.5)';
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var i = 0; i < 2; i++) {
        var off = ((t / 40 + x * 13 + i * 30) % 44) - 10;
        ctx.beginPath();
        ctx.moveTo(px + 8 + off * 0.4, py + 22 + i * 26);
        ctx.quadraticCurveTo(px + 26 + off * 0.4, py + 14 + i * 26,
                             px + 44 + off * 0.4, py + 22 + i * 26);
        ctx.stroke();
      }
    } else if (ch === '+') { // fort battlements
      ctx.fillStyle = '#6f6353';
      ctx.fillRect(px + 8, py + 8, TILE - 16, TILE - 16);
      ctx.fillStyle = '#85765f';
      ctx.fillRect(px + 14, py + 14, TILE - 28, TILE - 28);
      ctx.fillStyle = '#c9b896';
      [[8, 8], [TILE - 20, 8], [8, TILE - 20], [TILE - 20, TILE - 20]].forEach(function (o) {
        ctx.fillRect(px + o[0], py + o[1], 12, 12);
      });
      ctx.fillStyle = '#e8dcc0';
      ctx.font = 'bold 20px Georgia, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('✚', px + TILE / 2, py + TILE / 2 + 1);
    }
    ctx.strokeStyle = 'rgba(30,45,25,.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }

  function drawHighlight(ctx, tiles, fill, stroke) {
    Object.keys(tiles).forEach(function (k) {
      var p = k.split(','), x = +p[0] * TILE, y = +p[1] * TILE;
      ctx.fillStyle = fill;
      ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      if (stroke) {
        ctx.strokeStyle = stroke; ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
      }
    });
  }

  function drawUnit(ctx, unit, t, opts) {
    opts = opts || {};
    var cx = unit.x * TILE + TILE / 2, cy = unit.y * TILE + TILE / 2;
    if (opts.animX !== undefined) { cx = opts.animX; cy = opts.animY; }
    var player = unit.side === 'player';
    var bob = Math.sin(t / 420 + unit.id * 1.7) * 1.6;

    // ground shadow
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 24, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // token disc
    var grad = ctx.createRadialGradient(cx - 8, cy - 12 + bob, 6, cx, cy + bob, 30);
    if (player) { grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(1, '#d99a2b'); }
    else { grad.addColorStop(0, '#ffb3a0'); grad.addColorStop(1, '#b23a2e'); }
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy + bob, 26, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = player ? '#7a5210' : '#5e1a12';
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,.65)';
    ctx.beginPath(); ctx.arc(cx, cy + bob, 21.5, 0, Math.PI * 2); ctx.stroke();

    // class glyph
    ctx.fillStyle = player ? '#4a3205' : '#fff2ea';
    ctx.font = '30px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(T.CLASSES[unit.cls].glyph, cx, cy + bob + 1);

    if (unit.acted && !opts.forceColor) { // spent: grey veil
      ctx.fillStyle = 'rgba(40,40,45,.45)';
      ctx.beginPath(); ctx.arc(cx, cy + bob, 26, 0, Math.PI * 2); ctx.fill();
    }
    if (opts.selected) {
      ctx.strokeStyle = '#fff6c9'; ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -t / 60;
      ctx.beginPath(); ctx.arc(cx, cy + bob, 31, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (opts.targetable) {
      ctx.strokeStyle = '#ffdf4d'; ctx.lineWidth = 3;
      var pulse = 30 + Math.sin(t / 160) * 2.5;
      ctx.beginPath(); ctx.arc(cx, cy + bob, pulse, 0, Math.PI * 2); ctx.stroke();
    }

    // HP bar
    var w = 48, frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(cx - w / 2 - 1, cy + 29, w + 2, 9);
    ctx.fillStyle = frac > 0.5 ? '#5fd35f' : (frac > 0.25 ? '#f2c94c' : '#eb5757');
    ctx.fillRect(cx - w / 2, cy + 30, w * frac, 7);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px Verdana, sans-serif';
    ctx.fillText(unit.hp + '', cx, cy + 34);
  }

  function draw(state, ui, t) {
    var ctx = ui.ctx;
    for (var y = 0; y < T.H; y++)
      for (var x = 0; x < T.W; x++) drawTile(ctx, state, x, y, t);

    if (ui.moveTiles) drawHighlight(ctx, ui.moveTiles, 'rgba(80,170,255,.42)', 'rgba(190,230,255,.8)');
    if (ui.attackTiles) drawHighlight(ctx, ui.attackTiles, 'rgba(255,70,50,.40)', 'rgba(255,190,170,.85)');
    if (ui.healTiles) drawHighlight(ctx, ui.healTiles, 'rgba(90,230,140,.42)', 'rgba(200,255,220,.85)');

    if (ui.path && ui.path.length && ui.selected) {
      ctx.strokeStyle = 'rgba(255,246,180,.95)';
      ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(ui.selected.x * TILE + TILE / 2, ui.selected.y * TILE + TILE / 2);
      ui.path.forEach(function (p) {
        ctx.lineTo(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2);
      });
      ctx.stroke();
    }

    state.units.forEach(function (u) {
      if (!u.alive) return;
      if (ui.anim && ui.anim.unit === u) return; // drawn by animator
      drawUnit(ctx, u, t, {
        selected: ui.selected === u,
        targetable: !!(ui.targets && ui.targets[u.id]),
        forceColor: state.phase === 'enemy'
      });
    });

    if (ui.cursor) {
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(ui.cursor.x * TILE + 3, ui.cursor.y * TILE + 3, TILE - 6, TILE - 6);
    }

    // floating combat numbers
    ui.floaters = ui.floaters.filter(function (f) { return t - f.born < 1100; });
    ui.floaters.forEach(function (f) {
      var age = (t - f.born) / 1100;
      ctx.globalAlpha = 1 - age * age;
      ctx.font = 'bold 26px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      var fy = f.y * TILE + 16 - age * 34;
      ctx.strokeText(f.text, f.x * TILE + TILE / 2, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x * TILE + TILE / 2, fy);
      ctx.globalAlpha = 1;
    });
  }

  T.TILE = TILE;
  T.render = { draw: draw, drawUnit: drawUnit };
})();
