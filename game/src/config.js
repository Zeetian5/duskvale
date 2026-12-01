// Duskvale tuning: one place for every number the rest of the game reads, so the world, the
// renderer and the screenshot pilot all agree on sizes, speeds and costs.

/** The fixed step the simulation advances in, seconds. */
export const STEP = 1 / 60;

/** World size in tiles and pixels: a square island you can cross in about a minute. */
export const TILE = 32;
export const WORLD_TILES = 72;
export const WORLD_PX = TILE * WORLD_TILES;

/** The survivor: size, walk speed (px/s) and the reach of their hands. */
export const PLAYER = {
  radius: 11,
  speed: 148,
  reach: 46,
};

/** Vitals: both bars run 0..100. Hunger empties over a day; an empty belly eats health. */
export const VITALS = {
  max: 100,
  hungerPerSecond: 100 / 300,
  starveHealthPerSecond: 2.2,
  berryFood: 34,
  fireHealPerSecond: 5,
  fireWarmthRange: 92,
};

/** One full day in seconds, and where the phases fall as a fraction of it (0 = dawn). */
export const DAY_SECONDS = 300;
export const PHASE = {
  dawnEnd: 0.06,
  duskStart: 0.62,
  nightStart: 0.74,
  nightEnd: 0.97,
};

/** What building costs, in gathered stock. */
export const COSTS = {
  campfire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  snare: { wood: 2, stone: 1 },
};

/** Shades: the night threat. They shun firelight and strike on a slow, fair cooldown. */
export const SHADE = {
  radius: 13,
  speed: 96,
  damage: 9,
  strikeCooldown: 1.1,
  lightFear: 104,
  maxAlive: 7,
};

/** localStorage key for the best run (days survived, then gathered). */
export const BEST_KEY = 'duskvale-best-v1';
