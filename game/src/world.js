// Duskvale's world: the island, the survivor, the stock they gather, what they build and the
// shades that come with the dark. Pure simulation — no canvas, no DOM — stepped in fixed
// slices by main.js for play and by shots.js for the screenshot scenes, so a scene staged
// here is the real game, not a mock-up. All chance flows from the seeded rng handed in, so
// one seed is always the same island and the same run.

import { COSTS, DAY_SECONDS, PHASE, PLAYER, SHADE, TILE, VITALS, WORLD_PX, WORLD_TILES } from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_HIT = 4;
export const EVENT_EAT = 8;
export const EVENT_OVER = 16;
export const EVENT_SNARE = 32;

export const TILE_GRASS = 0;
export const TILE_SAND = 1;
export const TILE_WATER = 2;
export const TILE_DIRT = 3;

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';

export const BUILD_CAMPFIRE = 'campfire';
export const BUILD_WALL = 'wall';
export const BUILD_SNARE = 'snare';
export const BUILD_KINDS = [BUILD_CAMPFIRE, BUILD_WALL, BUILD_SNARE];

const CHOP_SECONDS = 0.27;
const BERRY_REGROW_SECONDS = 45;
const SHADE_SPAWN_SECONDS = 2.6;

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const state = {
    time: 0,
    day: 1,
    tod: 0.04,
    terrain: new Uint8Array(WORLD_TILES * WORLD_TILES),
    decor: [],
    nodes: [],
    builds: [],
    shades: [],
    floaters: [],
    player: { x: WORLD_PX / 2, y: WORLD_PX / 2, faceX: 0, faceY: 1, health: VITALS.max, hunger: 82, moving: false },
    inv: { wood: 0, stone: 0, berry: 0 },
    selected: BUILD_CAMPFIRE,
    gathered: 0,
    builtCount: 0,
    kills: 0,
    over: false,
    chopTimer: 0,
    shadeSpawnTimer: 0,
    target: null,
  };

  function tileAt(px, py) {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= WORLD_TILES || ty >= WORLD_TILES) return TILE_WATER;
    return state.terrain[ty * WORLD_TILES + tx];
  }

  function isWater(px, py) {
    return tileAt(px, py) === TILE_WATER;
  }

  function generate() {
    const centre = WORLD_TILES / 2;
    // Island shape: water past the shore radius, a sand ring on the beach, dirt worn into
    // clearings, grass everywhere else. One pond, off-centre, for a landmark.
    const pondX = centre + 14 + Math.floor(random() * 6);
    const pondY = centre - 16 + Math.floor(random() * 6);
    for (let ty = 0; ty < WORLD_TILES; ty += 1) {
      for (let tx = 0; tx < WORLD_TILES; tx += 1) {
        const d = Math.max(Math.abs(tx - centre + 0.5), Math.abs(ty - centre + 0.5)) + (random() - 0.5) * 2.2;
        let tile = TILE_GRASS;
        if (d > 33.5) tile = TILE_WATER;
        else if (d > 31.6) tile = TILE_SAND;
        const pd = Math.sqrt((tx - pondX) ** 2 + (ty - pondY) ** 2);
        if (pd < 3.4) tile = TILE_WATER;
        else if (pd < 4.3) tile = TILE_SAND;
        if (tile === TILE_GRASS && random() < 0.05) tile = TILE_DIRT;
        state.terrain[ty * WORLD_TILES + tx] = tile;
      }
    }
    // Decor the renderer paints but the rules ignore: grass tufts, flowers, pebbles.
    state.decor = [];
    for (let i = 0; i < 900; i += 1) {
      const x = random() * WORLD_PX;
      const y = random() * WORLD_PX;
      if (isWater(x, y)) continue;
      state.decor.push({ x, y, kind: Math.floor(random() * 3), sway: random() * Math.PI * 2 });
    }
    // Resource nodes, kept out of the spawn clearing and off the water.
    state.nodes = [];
    let nextId = 1;
    const scatter = (kind, count, hp) => {
      for (let i = 0; i < count; i += 1) {
        for (let tries = 0; tries < 24; tries += 1) {
          const x = 60 + random() * (WORLD_PX - 120);
          const y = 60 + random() * (WORLD_PX - 120);
          if (isWater(x, y)) continue;
          if (dist(x, y, WORLD_PX / 2, WORLD_PX / 2) < 120) continue;
          if (state.nodes.some((n) => dist(x, y, n.x, n.y) < 44)) continue;
          state.nodes.push({ id: nextId, kind, x, y, hp, maxHp: hp, berries: kind === NODE_BUSH, regrow: 0, wobble: random() * Math.PI * 2 });
          nextId += 1;
          break;
        }
      }
    };
    scatter(NODE_TREE, 170, 3);
    scatter(NODE_ROCK, 52, 3);
    scatter(NODE_BUSH, 46, 1);
  }

  function reset() {
    state.time = 0;
    state.day = 1;
    state.tod = 0.04;
    state.builds = [];
    state.shades = [];
    state.floaters = [];
    state.player = { x: WORLD_PX / 2, y: WORLD_PX / 2, faceX: 0, faceY: 1, health: VITALS.max, hunger: 82, moving: false };
    state.inv = { wood: 0, stone: 0, berry: 0 };
    state.selected = BUILD_CAMPFIRE;
    state.gathered = 0;
    state.builtCount = 0;
    state.kills = 0;
    state.over = false;
    state.chopTimer = 0;
    state.shadeSpawnTimer = 0;
    state.target = null;
    generate();
  }

  function canAfford(kind) {
    const cost = COSTS[kind];
    return Object.entries(cost).every(([item, n]) => state.inv[item] >= n);
  }

  function nearestNode(x, y, reach) {
    let best = null;
    let bestD = reach;
    for (const node of state.nodes) {
      const d = dist(x, y, node.x, node.y);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  function addFloater(x, y, text) {
    state.floaters.push({ x, y, text, t: 0 });
    if (state.floaters.length > 10) state.floaters.shift();
  }

  function gather(node) {
    const p = state.player;
    if (node.kind === NODE_TREE) {
      state.inv.wood += 1;
      state.gathered += 1;
      node.hp -= 1;
      addFloater(node.x, node.y - 26, '+1 wood');
      if (node.hp <= 0) {
        state.inv.wood += 1;
        addFloater(node.x, node.y - 44, 'timber!');
        state.nodes = state.nodes.filter((n) => n !== node);
      }
    } else if (node.kind === NODE_ROCK) {
      state.inv.stone += 1;
      state.gathered += 1;
      node.hp -= 1;
      addFloater(node.x, node.y - 22, '+1 stone');
      if (node.hp <= 0) state.nodes = state.nodes.filter((n) => n !== node);
    } else if (node.kind === NODE_BUSH && node.berries) {
      state.inv.berry += 2;
      state.gathered += 2;
      node.berries = false;
      node.regrow = BERRY_REGROW_SECONDS;
      addFloater(node.x, node.y - 22, '+2 berries');
    }
    p.faceX = Math.sign(node.x - p.x) || p.faceX;
    p.faceY = Math.sign(node.y - p.y) || 0;
  }

  function buildSpot() {
    const p = state.player;
    return { x: p.x + p.faceX * 34, y: p.y + p.faceY * 34 };
  }

  function spotFree(x, y) {
    if (isWater(x, y)) return false;
    if (state.nodes.some((n) => dist(x, y, n.x, n.y) < 26)) return false;
    if (state.builds.some((b) => dist(x, y, b.x, b.y) < 26)) return false;
    return true;
  }

  function tryBuild() {
    const kind = state.selected;
    if (!canAfford(kind)) return 0;
    const spot = buildSpot();
    if (!spotFree(spot.x, spot.y)) return 0;
    for (const [item, n] of Object.entries(COSTS[kind])) state.inv[item] -= n;
    state.builds.push({ kind, x: spot.x, y: spot.y, born: state.time });
    state.builtCount += 1;
    addFloater(spot.x, spot.y - 20, kind === BUILD_CAMPFIRE ? 'campfire lit' : kind === BUILD_WALL ? 'wall raised' : 'snare set');
    return EVENT_BUILD;
  }

  function isNight() {
    return state.tod >= PHASE.nightStart || state.tod < PHASE.dawnEnd - 0.03;
  }

  function step(dt, control, attract) {
    if (state.over) return 0;
    let events = 0;
    const p = state.player;
    state.time += dt;

    // The clock: tod wraps at dawn; a wrap is a new day survived.
    const before = state.tod;
    state.tod += dt / DAY_SECONDS;
    if (state.tod >= 1) {
      state.tod -= 1;
      state.day += 1;
    }
    if (before < PHASE.nightEnd && state.tod >= PHASE.nightEnd) {
      state.shades = [];
    }

    // Movement: keys, or a click target the input layer set.
    let mx = control.moveX || 0;
    let my = control.moveY || 0;
    if (control.target) state.target = control.target;
    if ((mx !== 0 || my !== 0)) state.target = null;
    if (state.target) {
      const d = dist(p.x, p.y, state.target.x, state.target.y);
      if (d < 6) state.target = null;
      else {
        mx = (state.target.x - p.x) / d;
        my = (state.target.y - p.y) / d;
      }
    }
    p.moving = mx !== 0 || my !== 0;
    if (p.moving) {
      const len = Math.sqrt(mx * mx + my * my) || 1;
      p.faceX = mx / len;
      p.faceY = my / len;
      let nx = p.x + (mx / len) * PLAYER.speed * dt;
      let ny = p.y + (my / len) * PLAYER.speed * dt;
      // Solids push back: trees, rocks and walls are circles the survivor slides around.
      const solids = [];
      for (const n of state.nodes) if (n.kind !== NODE_BUSH) solids.push({ x: n.x, y: n.y, r: 13 });
      for (const b of state.builds) if (b.kind === BUILD_WALL) solids.push({ x: b.x, y: b.y, r: 15 });
      for (const s of solids) {
        const d = dist(nx, ny, s.x, s.y);
        const min = s.r + PLAYER.radius - 2;
        if (d > 0.01 && d < min) {
          nx = s.x + ((nx - s.x) / d) * min;
          ny = s.y + ((ny - s.y) / d) * min;
        }
      }
      if (!isWater(nx, ny)) {
        p.x = Math.min(WORLD_PX - 20, Math.max(20, nx));
        p.y = Math.min(WORLD_PX - 20, Math.max(20, ny));
      }
    }

    // Gathering: hold the interact control near a node; each chop lands on a timer.
    state.chopTimer -= dt;
    if (control.interact && !attract) {
      const node = nearestNode(p.x, p.y, PLAYER.reach);
      if (node && state.chopTimer <= 0) {
        gather(node);
        state.chopTimer = CHOP_SECONDS;
        events |= EVENT_GATHER;
      }
    }

    // Eating and building are one-press controls the input layer edges for us.
    if (control.eat && state.inv.berry > 0 && p.hunger < VITALS.max) {
      state.inv.berry -= 1;
      p.hunger = Math.min(VITALS.max, p.hunger + VITALS.berryFood);
      addFloater(p.x, p.y - 30, 'ate a berry');
      events |= EVENT_EAT;
    }
    if (control.select) state.selected = control.select;
    if (control.build && !attract) events |= tryBuild();

    // Bushes regrow their berries.
    for (const node of state.nodes) {
      if (node.kind === NODE_BUSH && !node.berries) {
        node.regrow -= dt;
        if (node.regrow <= 0) node.berries = true;
      }
    }

    // Vitals: hunger always drains; an empty belly drains health; firelight mends.
    p.hunger = Math.max(0, p.hunger - VITALS.hungerPerSecond * dt);
    const nearFire = state.builds.some((b) => b.kind === BUILD_CAMPFIRE && dist(p.x, p.y, b.x, b.y) < VITALS.fireWarmthRange);
    if (p.hunger <= 0) p.health -= VITALS.starveHealthPerSecond * dt;
    if (nearFire && p.health > 0) p.health = Math.min(VITALS.max, p.health + VITALS.fireHealPerSecond * dt);

    // Shades: they rise at night, hunt the survivor, and hold off from firelight.
    const night = state.tod >= PHASE.nightStart && state.tod < PHASE.nightEnd;
    if (night && !attract) {
      state.shadeSpawnTimer -= dt;
      const wanted = Math.min(SHADE.maxAlive, 2 + state.day * 2);
      if (state.shadeSpawnTimer <= 0 && state.shades.length < wanted) {
        state.shadeSpawnTimer = SHADE_SPAWN_SECONDS;
        const angle = random() * Math.PI * 2;
        const sx = p.x + Math.cos(angle) * 430;
        const sy = p.y + Math.sin(angle) * 430;
        if (!isWater(sx, sy) && sx > 30 && sy > 30 && sx < WORLD_PX - 30 && sy < WORLD_PX - 30) {
          state.shades.push({ x: sx, y: sy, strike: 0, wobble: random() * Math.PI * 2 });
        }
      }
    }
    const fires = state.builds.filter((b) => b.kind === BUILD_CAMPFIRE);
    for (const shade of [...state.shades]) {
      shade.strike -= dt;
      // A snare ends a shade that blunders into it.
      const snare = state.builds.find((b) => b.kind === BUILD_SNARE && dist(shade.x, shade.y, b.x, b.y) < 18);
      if (snare) {
        state.builds = state.builds.filter((b) => b !== snare);
        state.shades = state.shades.filter((s) => s !== shade);
        state.kills += 1;
        addFloater(snare.x, snare.y - 16, 'shade snared!');
        events |= EVENT_SNARE;
        continue;
      }
      let vx = p.x - shade.x;
      let vy = p.y - shade.y;
      const d = Math.sqrt(vx * vx + vy * vy) || 1;
      vx /= d;
      vy /= d;
      // Firelight pushes them back: inside a fire's fear radius they circle instead of closing.
      let feared = false;
      for (const fire of fires) {
        const fd = dist(shade.x, shade.y, fire.x, fire.y);
        if (fd < SHADE.lightFear) {
          feared = true;
          const away = Math.atan2(shade.y - fire.y, shade.x - fire.x);
          const tangent = away + Math.PI / 2;
          vx = Math.cos(tangent) * 0.8 + Math.cos(away) * 0.4;
          vy = Math.sin(tangent) * 0.8 + Math.sin(away) * 0.4;
        }
      }
      shade.x += vx * SHADE.speed * dt * (feared ? 0.55 : 1);
      shade.y += vy * SHADE.speed * dt * (feared ? 0.55 : 1);
      if (d < PLAYER.radius + SHADE.radius + 2 && shade.strike <= 0) {
        shade.strike = SHADE.strikeCooldown;
        p.health -= SHADE.damage;
        events |= EVENT_HIT;
        addFloater(p.x, p.y - 34, `-${SHADE.damage} health`);
        shade.x -= vx * 26;
        shade.y -= vy * 26;
      }
    }

    // Floaters rise and fade.
    for (const f of state.floaters) {
      f.t += dt;
      f.y -= 14 * dt;
    }
    state.floaters = state.floaters.filter((f) => f.t < 1.15);

    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, canAfford, nearestNode, isNight, buildSpot, spotFree };
}
