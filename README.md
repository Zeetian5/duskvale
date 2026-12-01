[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Zeetian5/duskvale/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Zeetian5/duskvale/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Duskvale — a tiny survival

One island. One survivor. The shades come with the dark.

Duskvale is a complete, original top-down survival game that plays offline in a desktop
browser from static files — no build step, no network request, no libraries. Every island is
grown from a seed, so a shared seed is the same island for everyone.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and visit
http://localhost:8080).

- **WASD / arrow keys** — walk (or click the ground to walk there)
- **E** (hold) — gather from the nearest tree, rock or berry bush
- **Q** — eat a berry (+34 hunger)
- **1 / 2 / 3** — choose what to build: campfire (5 wood, 3 stone), wooden wall (4 wood),
  snare (2 wood, 1 stone)
- **F** — build it on the dashed ring in front of you
- **P / Esc** — pause

By day: gather wood and stone, pick berries, and raise a campfire before dark. Hunger drains
all day and an empty belly drains health; standing in firelight mends you. By night the
**shades** rise and hunt you — they shun firelight and circle at its edge, a snare ends one
that blunders in, and a strike costs 9 health. Survive as many days as you can.

## What's in the screenshots

1. `1-start.jpg` — the title at dawn.
2. `2-play.jpg` — late morning of a real run: wood, stone and berries gathered, a campfire
   and a wall raised, health and hunger on the HUD.
3. `3-night.jpg` — the same camp after dark: shades closing to the edge of the firelight.
4. `4-camp.jpg` — the camp grown by dusk: a second wall and a snare set.

Each scene is staged by the game's own code (`game/src/shots.js` plays the real rules
forward with a simple pilot), so a screenshot is the game itself, never a mock-up. Reproduce
them by opening `game/index.html?shot=play&seed=7` (see `shots.json`) in a browser.

## Layout

- `main.ts` — the hand-in program (Node 22): copies `game/` and `screenshots/` to the output
  and writes `dossier.json` with the vendored library.
- `game/` — the playable game: `index.html` plus ES modules under `src/` (`world.js` is the
  whole simulation — island, vitals, gathering, building, shades; `render.js` paints it;
  `shots.js` stages the screenshot scenes).
- `vendor/makefun-game.ts` — the make.fun dossier library, copied from the kit unchanged.
- `serve.ts` — a tiny local static server for play-testing.

MIT licensed — see `LICENSE`.
