// The screenshot scenes behind ?shot=start|play|night|camp. Each one plays the real rules
// forward from a fresh island: a simple pilot walks the survivor to the nearest tree, rock
// and berry bush, gathers, and raises a campfire and a wall — so what the camera catches is
// a real run at that hour, and the same seed always stages the same frame.

import { DAY_SECONDS, PHASE, PLAYER, STEP } from './config.js';
import { BUILD_CAMPFIRE, BUILD_SNARE, BUILD_WALL, NODE_BUSH, NODE_ROCK, NODE_TREE } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { moveX: 0, moveY: 0, interact: false, eat: false, build: false, select: null, target: null };

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function nearest(state, kind, pred = () => true) {
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    if (node.kind !== kind || !pred(node)) continue;
    const d = dist(state.player.x, state.player.y, node.x, node.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Walk toward (x, y) until within `stop` of it; returns true on arrival. */
function walkTo(world, x, y, stop) {
  const p = world.state.player;
  const d = dist(p.x, p.y, x, y);
  if (d <= stop) {
    world.step(STEP, IDLE, false);
    return true;
  }
  world.step(STEP, { ...IDLE, moveX: (x - p.x) / d, moveY: (y - p.y) / d }, false);
  return false;
}

function gatherUntil(world, kind, have, pred) {
  const state = world.state;
  let guard = 60 * 120;
  while (!have(state) && guard > 0) {
    guard -= 1;
    const node = nearest(state, kind, pred);
    if (!node) break;
    if (walkTo(world, node.x, node.y, PLAYER.reach - 8)) {
      world.step(STEP, { ...IDLE, interact: true }, false);
    }
  }
}

/** Face a clear spot and build there; tries the four compass facings in order. */
function buildHere(world, kind) {
  const state = world.state;
  world.step(STEP, { ...IDLE, select: kind }, false);
  const faces = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (const [fx, fy] of faces) {
    // A one-step nudge sets the facing the build spot is read from.
    world.step(STEP, { ...IDLE, moveX: fx, moveY: fy }, false);
    const spot = world.buildSpot();
    if (world.spotFree(spot.x, spot.y)) {
      world.step(STEP, { ...IDLE, build: true }, false);
      return true;
    }
  }
  return false;
}

/** The shared morning: gather a camp's worth of stock, raise the fire and a wall beside it. */
function runMorning(world) {
  const state = world.state;
  gatherUntil(world, NODE_TREE, (s) => s.inv.wood >= 15);
  gatherUntil(world, NODE_ROCK, (s) => s.inv.stone >= 5);
  gatherUntil(world, NODE_BUSH, (s) => s.inv.berry >= 2, (n) => n.berries);
  buildHere(world, BUILD_CAMPFIRE);
  buildHere(world, BUILD_WALL);
  // Stand by the fire, fed, as the scene settles.
  const fire = state.builds.find((b) => b.kind === BUILD_CAMPFIRE);
  if (fire) {
    let guard = 60 * 10;
    while (!walkTo(world, fire.x + 30, fire.y + 26, 8) && guard > 0) guard -= 1;
  }
  if (state.inv.berry > 0 && state.player.hunger < 70) world.step(STEP, { ...IDLE, eat: true }, false);
}

/**
 * Set `world` to the named scene and return the screen to draw over it. `start` is the title
 * at dawn; `play` is late morning with a camp raised; `night` is the same camp after dark
 * with shades at the firelight's edge; `camp` is the camp grown — a second wall and a snare —
 * in the last of the dusk.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name !== 'play' && name !== 'night' && name !== 'camp') {
    for (let i = 0; i < 4 / STEP; i += 1) world.step(STEP, IDLE, true);
    return { screen: SCREEN_TITLE, best: null };
  }
  runMorning(world);
  if (name === 'play') {
    state.tod = 0.25;
    for (let i = 0; i < 2.5 / STEP; i += 1) world.step(STEP, IDLE, false);
    return { screen: SCREEN_PLAY, best: null };
  }
  if (name === 'camp') {
    buildHere(world, BUILD_WALL);
    buildHere(world, BUILD_SNARE);
    state.tod = PHASE.duskStart + 0.03;
    for (let i = 0; i < 2 / STEP; i += 1) world.step(STEP, IDLE, false);
    return { screen: SCREEN_PLAY, best: null };
  }
  // night: the same camp, hours on. Hunger has bitten, a shade has already struck once, and
  // the rest of the pack is closing to the edge of the firelight.
  state.tod = PHASE.nightStart + 0.05;
  state.player.hunger = 46;
  state.player.health = 74;
  const fire = state.builds.find((b) => b.kind === BUILD_CAMPFIRE);
  const cx = fire ? fire.x : state.player.x;
  const cy = fire ? fire.y : state.player.y;
  // Staged on the landward side of the fire (the pond lies the other way), closing in.
  const angles = [0.4, 1.15, 1.7, 2.2, 2.95];
  for (const a of angles) {
    state.shades.push({ x: cx + Math.cos(a) * 168, y: cy + Math.sin(a) * 155, strike: 0, wobble: a * 3.1 });
  }
  for (let i = 0; i < 3.5 / STEP; i += 1) world.step(STEP, IDLE, false);
  return { screen: SCREEN_PLAY, best: null };
}
