# Emberfall Tactics

[![make.fun bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/badge.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/lmt2026/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/lmt2026/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Entry for the make.fun bounty **"Make the best turn-based tactics game"**:
https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

A complete, offline, turn-based squad tactics game in the browser.
Open `game/index.html` — no build step, no network, no external assets.

## How to play

- Click a golden unit: **blue tiles** are where it can move (terrain costs
  apply), **red tiles** are its attack reach from those tiles.
- Move, then click a pulsing enemy to see a **damage forecast** (including
  counterattack and LETHAL warnings) before you commit. Or Wait, or Undo.
- Five classes: Knight (armored front line), Archer (range 2–3), Mage
  (huge damage, no armor), Cavalry (6-tile flanker), Cleric (heals allies).
- Terrain matters: **forest** +2 DEF, **hill** +2 ATK, **fort** +3 DEF and
  heals 3 HP/turn, **river** is impassable.
- The enemy commander advances, focus-fires wounded units, takes lethal
  shots, uses defensive ground, and keeps its cleric behind the line.
- Three maps (Ember Ford, Thornwood Ambush, The Ashen Crown) with par
  turns and a 1–3 star rating. Tab = next unit, Esc = undo, Enter = end turn.

## Source layout

- `game/src/rng.js` — seeded RNG (reproducible battles)
- `game/src/maps.js` — terrain, unit classes, the three maps
- `game/src/engine.js` — state, Dijkstra movement ranges, combat, win/lose
- `game/src/ai.js` — enemy commander scoring
- `game/src/render.js` — canvas battlefield, highlights, HP bars, floaters
- `game/src/main.js` — game flow, input, HUD, screenshot staging
- `main.ts` — hand-in program (copies game + screenshots, writes dossier)
