// maps.js — terrain definitions, unit classes and the three battle maps.
// Terrain chars: '.' plain, 'F' forest, 'H' hill, '~' water, '+' fort.
(function () {
  'use strict';

  var TERRAIN = {
    '.': { name: 'Plain',  cost: 1, def: 0, atk: 0, heal: 0, passable: true },
    'F': { name: 'Forest', cost: 2, def: 2, atk: 0, heal: 0, passable: true },
    'H': { name: 'Hill',   cost: 2, def: 1, atk: 2, heal: 0, passable: true },
    '~': { name: 'River',  cost: 99, def: 0, atk: 0, heal: 0, passable: false },
    '+': { name: 'Fort',   cost: 1, def: 3, atk: 0, heal: 3, passable: true }
  };

  // move: movement points; range: [min,max] attack distance (Manhattan);
  // hp/atk/def: combat stats; glyph: drawn on the unit token.
  var CLASSES = {
    knight:  { name: 'Knight',  move: 4, range: [1, 1], hp: 28, atk: 10, def: 4, glyph: '♞', blurb: 'Armored front line. Holds ground.' },
    archer:  { name: 'Archer',  move: 4, range: [2, 3], hp: 19, atk: 9,  def: 1, glyph: '➶', blurb: 'Shoots over 2–3 tiles. Fragile up close.' },
    mage:    { name: 'Mage',    move: 3, range: [1, 2], hp: 17, atk: 13, def: 0, glyph: '✦', blurb: 'Huge damage, no armor. Protect her.' },
    cavalry: { name: 'Cavalry', move: 6, range: [1, 1], hp: 23, atk: 9,  def: 2, glyph: '♘', blurb: 'Fast flanker. Six tiles a turn.' },
    cleric:  { name: 'Cleric',  move: 4, range: [1, 1], hp: 20, atk: 6,  def: 2, glyph: '✚', blurb: 'Heals allies for 9 instead of attacking.' }
  };

  var MAPS = [
    {
      name: 'Ember Ford',
      sub: 'Hold the river crossing',
      par: 6,
      rows: [
        '....~~......',
        '..F.~~..F...',
        '....~~......',
        '.H..++..H.F.',
        '....~~......',
        '..F.~~...F..',
        '....~~..H...',
        '.F..~~......',
        '....~~..F...'
      ],
      player: [
        ['knight', 3, 4], ['archer', 2, 3], ['mage', 1, 5],
        ['cavalry', 3, 6], ['cleric', 2, 5]
      ],
      enemy: [
        ['knight', 8, 4], ['archer', 9, 3], ['cavalry', 8, 6],
        ['mage', 10, 5], ['knight', 9, 5]
      ]
    },
    {
      name: 'Thornwood Ambush',
      sub: 'Use the forest. Mind the fort.',
      par: 7,
      rows: [
        'F..F....F..F',
        '.FF..HH..FF.',
        '..F..HH...F.',
        '....FF......',
        '.F..++..FF..',
        '....FF...H..',
        '..F....F....',
        '.FF..~~..F..',
        'F....~~...FF'
      ],
      player: [
        ['knight', 1, 4], ['archer', 0, 3], ['mage', 0, 5],
        ['cavalry', 2, 6], ['cleric', 1, 5]
      ],
      enemy: [
        ['knight', 10, 4], ['archer', 11, 3], ['cavalry', 9, 6],
        ['mage', 11, 5], ['knight', 9, 2], ['archer', 10, 7]
      ]
    },
    {
      name: 'The Ashen Crown',
      sub: 'Break the last garrison',
      par: 8,
      rows: [
        'H....~~....H',
        '...F.~~.F...',
        '..H..++..H..',
        '....F..F....',
        '.F...++...F.',
        '....F..F....',
        '..H..++..H..',
        '...F.~~.F...',
        'H....~~....H'
      ],
      player: [
        ['knight', 2, 4], ['archer', 1, 3], ['mage', 1, 5],
        ['cavalry', 3, 6], ['cleric', 2, 5], ['knight', 3, 2]
      ],
      enemy: [
        ['knight', 9, 4], ['archer', 10, 3], ['mage', 10, 5],
        ['cavalry', 8, 6], ['knight', 8, 2], ['cleric', 9, 5],
        ['archer', 10, 6]
      ]
    }
  ];

  window.Tactics = window.Tactics || {};
  window.Tactics.TERRAIN = TERRAIN;
  window.Tactics.CLASSES = CLASSES;
  window.Tactics.MAPS = MAPS;
})();
