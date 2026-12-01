// Duskvale's renderer: paints the island, the survivor, their camp and the night onto the
// canvas, then the HUD the brief asks a screenshot to show — health and hunger readouts, the
// day and its phase, and the inventory with what everything costs to build. Terrain is
// pre-rendered once per island to an offscreen canvas; the darkness of night is painted
// as stacked rings cut around each light, so a lit campfire genuinely holds a pool of
// light the shades gather at the edge of.

import { COSTS, PHASE, PLAYER, TILE, VITALS, WORLD_PX, WORLD_TILES } from './config.js';
import { BUILD_CAMPFIRE, BUILD_SNARE, BUILD_WALL, NODE_BUSH, NODE_ROCK, NODE_TREE, TILE_DIRT, TILE_SAND, TILE_WATER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = "'Avenir Next', 'Segoe UI', system-ui, sans-serif";
const FONT_DISPLAY = "Georgia, 'Times New Roman', serif";

function phaseName(tod) {
  if (tod < PHASE.dawnEnd) return 'Dawn';
  if (tod < PHASE.duskStart) return 'Day';
  if (tod < PHASE.nightStart) return 'Dusk';
  if (tod < PHASE.nightEnd) return 'Night';
  return 'Dawn';
}

/** How dark the world is: 0 in full day, up to 0.8 in deep night, warm ramps at both ends. */
function darkness(tod) {
  if (tod < PHASE.dawnEnd) return 0.55 * (1 - tod / PHASE.dawnEnd);
  if (tod < PHASE.duskStart) return 0;
  if (tod < PHASE.nightStart) return 0.72 * ((tod - PHASE.duskStart) / (PHASE.nightStart - PHASE.duskStart));
  if (tod < PHASE.nightEnd) return 0.72 + 0.08 * Math.sin(((tod - PHASE.nightStart) / (PHASE.nightEnd - PHASE.nightStart)) * Math.PI);
  return 0.55 * (1 - (tod - PHASE.nightEnd) / (1 - PHASE.nightEnd));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let viewW = 0;
  let viewH = 0;
  let terrainCanvas = null;
  let terrainFor = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function renderTerrain(state) {
    terrainCanvas = document.createElement('canvas');
    terrainCanvas.width = WORLD_PX;
    terrainCanvas.height = WORLD_PX;
    const g = terrainCanvas.getContext('2d');
    for (let ty = 0; ty < WORLD_TILES; ty += 1) {
      for (let tx = 0; tx < WORLD_TILES; tx += 1) {
        const tile = state.terrain[ty * WORLD_TILES + tx];
        const v = hash(tx, ty);
        let fill;
        if (tile === TILE_WATER) fill = v < 0.5 ? '#2e6f8e' : '#2a6887';
        else if (tile === TILE_SAND) fill = v < 0.5 ? '#d9c08a' : '#d2b87f';
        else if (tile === TILE_DIRT) fill = v < 0.5 ? '#8a6b48' : '#82643f';
        else fill = v < 0.33 ? '#5d9247' : v < 0.66 ? '#639c4c' : '#579040';
        g.fillStyle = fill;
        g.fillRect(tx * TILE, ty * TILE, TILE + 1, TILE + 1);
        if (tile === TILE_WATER && v > 0.72) {
          g.strokeStyle = 'rgba(255,255,255,0.16)';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(tx * TILE + 6, ty * TILE + 16 + v * 8);
          g.lineTo(tx * TILE + 20, ty * TILE + 16 + v * 8);
          g.stroke();
        }
      }
    }
    terrainFor = state.terrain;
  }

  function drawTree(g, node, time) {
    const sway = Math.sin(time * 0.9 + node.wobble) * 1.6;
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath();
    g.ellipse(node.x + 4, node.y + 8, 20, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#6d4c2f';
    g.fillRect(node.x - 3, node.y - 2, 6, 12);
    const hurt = node.hp < node.maxHp;
    g.fillStyle = hurt ? '#3f7031' : '#47803a';
    g.beginPath();
    g.arc(node.x + sway, node.y - 16, 19, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = hurt ? '#4c8140' : '#559347';
    g.beginPath();
    g.arc(node.x - 9 + sway, node.y - 8, 13, 0, Math.PI * 2);
    g.arc(node.x + 10 + sway, node.y - 9, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.beginPath();
    g.arc(node.x - 5 + sway, node.y - 22, 8, 0, Math.PI * 2);
    g.fill();
  }

  function drawRock(g, node) {
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.beginPath();
    g.ellipse(node.x + 3, node.y + 7, 17, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = node.hp < node.maxHp ? '#7e8288' : '#8f939a';
    g.beginPath();
    g.moveTo(node.x - 15, node.y + 6);
    g.lineTo(node.x - 8, node.y - 9);
    g.lineTo(node.x + 2, node.y - 14);
    g.lineTo(node.x + 13, node.y - 5);
    g.lineTo(node.x + 15, node.y + 6);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.moveTo(node.x - 8, node.y - 9);
    g.lineTo(node.x + 2, node.y - 14);
    g.lineTo(node.x + 6, node.y - 4);
    g.lineTo(node.x - 3, node.y - 2);
    g.closePath();
    g.fill();
  }

  function drawBush(g, node, time) {
    const sway = Math.sin(time * 1.1 + node.wobble) * 1.1;
    g.fillStyle = '#3c6e33';
    g.beginPath();
    g.arc(node.x + sway, node.y, 13, 0, Math.PI * 2);
    g.arc(node.x - 8 + sway, node.y + 4, 9, 0, Math.PI * 2);
    g.arc(node.x + 8 + sway, node.y + 4, 9, 0, Math.PI * 2);
    g.fill();
    if (node.berries) {
      g.fillStyle = '#d64550';
      const dots = [[-6, -3], [3, -7], [7, 2], [-2, 4], [0, -1]];
      for (const [dx, dy] of dots) {
        g.beginPath();
        g.arc(node.x + dx + sway, node.y + dy, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  function drawCampfire(g, build, time) {
    g.fillStyle = '#9a9a94';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      g.beginPath();
      g.arc(build.x + Math.cos(a) * 13, build.y + Math.sin(a) * 9, 3.4, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = '#5d4028';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(build.x - 9, build.y + 4);
    g.lineTo(build.x + 9, build.y - 2);
    g.moveTo(build.x - 8, build.y - 3);
    g.lineTo(build.x + 8, build.y + 5);
    g.stroke();
    const flick = Math.sin(time * 11 + build.x) * 0.18 + Math.sin(time * 23 + build.y) * 0.1;
    g.fillStyle = '#e86a17';
    g.beginPath();
    g.ellipse(build.x, build.y - 6, 6.5, 11 + flick * 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f7b731';
    g.beginPath();
    g.ellipse(build.x, build.y - 4, 3.6, 6.5 + flick * 4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.ellipse(build.x, build.y - 2, 1.7, 3, 0, 0, Math.PI * 2);
    g.fill();
  }

  function drawWall(g, build) {
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(build.x - 16, build.y + 6, 34, 6);
    g.fillStyle = '#8a6844';
    g.fillRect(build.x - 17, build.y - 12, 34, 9);
    g.fillRect(build.x - 17, build.y - 2, 34, 9);
    g.fillStyle = '#77572f';
    g.fillRect(build.x - 17, build.y - 12, 4, 20);
    g.fillRect(build.x + 13, build.y - 12, 4, 20);
    g.fillRect(build.x - 2, build.y - 12, 3, 20);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 1;
    g.strokeRect(build.x - 17, build.y - 12, 34, 9);
    g.strokeRect(build.x - 17, build.y - 2, 34, 9);
  }

  function drawSnare(g, build) {
    g.strokeStyle = '#c9b083';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(build.x, build.y + 2, 11, 6, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#6d4c2f';
    g.fillRect(build.x + 8, build.y - 8, 3, 10);
  }

  function drawPlayer(g, state) {
    const p = state.player;
    const bob = p.moving ? Math.sin(state.time * 11) * 1.6 : Math.sin(state.time * 2.2) * 0.7;
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath();
    g.ellipse(p.x, p.y + 11, 12, 5, 0, 0, Math.PI * 2);
    g.fill();
    // Cloak: a hooded figure in rust red, satchel on the back, face turned the way they walk.
    g.fillStyle = '#a63d2a';
    g.beginPath();
    g.moveTo(p.x, p.y - 14 + bob);
    g.lineTo(p.x - 10, p.y + 10 + bob);
    g.quadraticCurveTo(p.x, p.y + 14 + bob, p.x + 10, p.y + 10 + bob);
    g.closePath();
    g.fill();
    g.fillStyle = '#7e2d1f';
    g.fillRect(p.x + (p.faceX >= 0 ? -11 : 5), p.y + 1 + bob, 6, 8);
    g.fillStyle = '#8a5a33';
    g.beginPath();
    g.arc(p.x, p.y - 12 + bob, 7.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f0c297';
    g.beginPath();
    g.arc(p.x + p.faceX * 2.4, p.y - 11 + bob + p.faceY * 1.2, 5.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5d2f1d';
    g.beginPath();
    g.arc(p.x, p.y - 15.5 + bob, 6.4, Math.PI, Math.PI * 2);
    g.fill();
  }

  function drawShade(g, shade, time) {
    const bob = Math.sin(time * 3.1 + shade.wobble) * 2.4;
    g.fillStyle = 'rgba(6,4,18,0.30)';
    g.beginPath();
    g.ellipse(shade.x, shade.y + 12, 13, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#171233';
    g.beginPath();
    g.moveTo(shade.x - 11, shade.y + 10 + bob);
    g.quadraticCurveTo(shade.x - 13, shade.y - 12 + bob, shade.x, shade.y - 15 + bob);
    g.quadraticCurveTo(shade.x + 13, shade.y - 12 + bob, shade.x + 11, shade.y + 10 + bob);
    g.quadraticCurveTo(shade.x + 5, shade.y + 5 + bob, shade.x, shade.y + 10 + bob);
    g.quadraticCurveTo(shade.x - 5, shade.y + 5 + bob, shade.x - 11, shade.y + 10 + bob);
    g.fill();
    g.fillStyle = '#ffd94d';
    g.beginPath();
    g.arc(shade.x - 4, shade.y - 6 + bob, 1.9, 0, Math.PI * 2);
    g.arc(shade.x + 4, shade.y - 6 + bob, 1.9, 0, Math.PI * 2);
    g.fill();
  }

  function bar(g, x, y, w, h, frac, fill, label, value) {
    g.fillStyle = 'rgba(10,12,20,0.62)';
    g.fillRect(x - 4, y - 4, w + 8, h + 22);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(x, y, w, h);
    g.fillStyle = fill;
    g.fillRect(x, y, Math.max(0, Math.min(w, w * frac)), h);
    g.fillStyle = '#fff';
    g.font = `600 11px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(label, x, y + h + 13);
    g.textAlign = 'right';
    g.fillText(String(Math.ceil(value)), x + w, y + h + 13);
    g.textAlign = 'left';
  }

  function slot(g, x, y, size, drawIcon, count, opts = {}) {
    g.fillStyle = opts.selected ? 'rgba(255,205,92,0.92)' : 'rgba(10,12,20,0.62)';
    g.fillRect(x, y, size, size);
    g.strokeStyle = opts.selected ? '#ffe9a8' : 'rgba(255,255,255,0.35)';
    g.lineWidth = opts.selected ? 2.4 : 1.2;
    g.strokeRect(x, y, size, size);
    drawIcon(g, x + size / 2, y + size / 2 - 3);
    g.fillStyle = opts.dim ? 'rgba(255,255,255,0.45)' : '#fff';
    g.font = `700 14px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(count, x + size / 2, y + size - 5);
    g.textAlign = 'left';
  }

  const icons = {
    wood(g, cx, cy) {
      g.strokeStyle = '#a9743f';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(cx - 8, cy + 5);
      g.lineTo(cx + 8, cy - 5);
      g.stroke();
      g.fillStyle = '#d9b380';
      g.beginPath();
      g.arc(cx + 8, cy - 5, 3.6, 0, Math.PI * 2);
      g.fill();
    },
    stone(g, cx, cy) {
      g.fillStyle = '#a7abb3';
      g.beginPath();
      g.moveTo(cx - 8, cy + 5);
      g.lineTo(cx - 4, cy - 5);
      g.lineTo(cx + 4, cy - 7);
      g.lineTo(cx + 9, cy + 1);
      g.lineTo(cx + 7, cy + 5);
      g.closePath();
      g.fill();
    },
    berry(g, cx, cy) {
      g.fillStyle = '#d64550';
      g.beginPath();
      g.arc(cx - 4, cy + 2, 5, 0, Math.PI * 2);
      g.arc(cx + 5, cy + 2, 5, 0, Math.PI * 2);
      g.arc(cx, cy - 4, 5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#3c6e33';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, cy - 7);
      g.lineTo(cx + 3, cy - 11);
      g.stroke();
    },
    campfire(g, cx, cy) {
      g.fillStyle = '#e86a17';
      g.beginPath();
      g.ellipse(cx, cy, 5, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f7b731';
      g.beginPath();
      g.ellipse(cx, cy + 2, 2.8, 4.6, 0, 0, Math.PI * 2);
      g.fill();
    },
    wall(g, cx, cy) {
      g.fillStyle = '#a97a4c';
      g.fillRect(cx - 9, cy - 6, 18, 5);
      g.fillRect(cx - 9, cy + 1, 18, 5);
    },
    snare(g, cx, cy) {
      g.strokeStyle = '#d9c391';
      g.lineWidth = 2.4;
      g.beginPath();
      g.ellipse(cx, cy + 1, 8, 5, 0, 0, Math.PI * 2);
      g.stroke();
    },
  };

  function costText(kind) {
    return Object.entries(COSTS[kind]).map(([item, n]) => `${n}${item === 'wood' ? 'w' : 's'}`).join(' ');
  }

  function drawHud(g, state, world) {
    const p = state.player;
    bar(g, 18, 16, 168, 12, p.health / VITALS.max, p.health < 30 ? '#e0483e' : '#d94f43', 'HEALTH', p.health);
    bar(g, 18, 56, 168, 12, p.hunger / VITALS.max, '#e8a13a', 'HUNGER', p.hunger);

    // Day and phase, top right, with a small sun/moon dial.
    g.fillStyle = 'rgba(10,12,20,0.62)';
    g.fillRect(viewW - 150, 12, 132, 46);
    g.fillStyle = '#fff';
    g.font = `700 15px ${FONT}`;
    g.textAlign = 'right';
    g.fillText(`DAY ${state.day}`, viewW - 28, 32);
    g.font = `600 11px ${FONT}`;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillText(phaseName(state.tod).toUpperCase(), viewW - 28, 49);
    const night = state.tod >= PHASE.nightStart || state.tod < PHASE.dawnEnd;
    g.fillStyle = night ? '#e8e4d0' : '#ffd94d';
    g.beginPath();
    g.arc(viewW - 132, 35, 8, 0, Math.PI * 2);
    g.fill();
    if (night) {
      g.fillStyle = 'rgba(10,12,20,0.62)';
      g.beginPath();
      g.arc(viewW - 128, 32, 7, 0, Math.PI * 2);
      g.fill();
    }
    g.textAlign = 'left';

    // Inventory and build bar, bottom centre.
    const size = 46;
    const gap = 8;
    const kinds = [BUILD_CAMPFIRE, BUILD_WALL, BUILD_SNARE];
    const totalW = size * 6 + gap * 6;
    let x = (viewW - totalW) / 2;
    const y = viewH - size - 14;
    slot(g, x, y, size, icons.wood, String(state.inv.wood));
    x += size + gap;
    slot(g, x, y, size, icons.stone, String(state.inv.stone));
    x += size + gap;
    slot(g, x, y, size, icons.berry, String(state.inv.berry));
    x += size + gap * 2;
    kinds.forEach((kind, i) => {
      const afford = world.canAfford(kind);
      slot(g, x, y, size, icons[kind], costText(kind), { selected: state.selected === kind, dim: !afford });
      g.fillStyle = '#fff';
      g.font = `700 10px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(String(i + 1), x + 8, y + 12);
      g.textAlign = 'left';
      x += size + gap;
    });

    // Build ghost: where the selected thing will stand, and whether it can.
    const spot = world.buildSpot();
    const ok = world.spotFree(spot.x, spot.y) && world.canAfford(state.selected);
    g.strokeStyle = ok ? 'rgba(120,255,140,0.85)' : 'rgba(255,90,80,0.85)';
    g.lineWidth = 2;
    g.setLineDash([5, 4]);
    g.beginPath();
    g.arc(spot.x - camX(state), spot.y - camY(state), 15, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.font = `500 11.5px ${FONT}`;
    g.fillText('WASD move · E gather · Q eat berry · 1/2/3 pick · F build · click: walk', 16, viewH - 16);
    if (state.day === 1 && state.tod < 0.3) {
      g.textAlign = 'center';
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.font = `600 14px ${FONT}`;
      g.fillText('Gather wood and stone, raise a campfire before dark — the shades shun firelight.', viewW / 2, 30);
      g.textAlign = 'left';
    }
  }

  let camPos = { x: 0, y: 0 };
  function camX(state) {
    return camPos.x;
  }
  function camY(state) {
    return camPos.y;
  }

  function draw(state, screen, best, world) {
    if (terrainFor !== state.terrain) renderTerrain(state);
    const p = state.player;
    camPos = {
      x: Math.min(Math.max(p.x - viewW / 2, 0), Math.max(0, WORLD_PX - viewW)),
      y: Math.min(Math.max(p.y - viewH / 2, 0), Math.max(0, WORLD_PX - viewH)),
    };
    if (viewW > WORLD_PX) camPos.x = (WORLD_PX - viewW) / 2;
    if (viewH > WORLD_PX) camPos.y = (WORLD_PX - viewH) / 2;

    ctx.fillStyle = '#274f66';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.drawImage(terrainCanvas, -camPos.x, -camPos.y);

    ctx.save();
    ctx.translate(-camPos.x, -camPos.y);

    // Decor: tufts and flowers swaying a little.
    ctx.strokeStyle = 'rgba(38,84,32,0.8)';
    ctx.lineWidth = 1.6;
    for (const d of state.decor) {
      if (d.x < camPos.x - 20 || d.y < camPos.y - 20 || d.x > camPos.x + viewW + 20 || d.y > camPos.y + viewH + 20) continue;
      const sway = Math.sin(state.time * 1.4 + d.sway) * 1.4;
      if (d.kind === 0) {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + sway, d.y - 6);
        ctx.moveTo(d.x + 3, d.y);
        ctx.lineTo(d.x + 3 + sway, d.y - 5);
        ctx.stroke();
      } else if (d.kind === 1) {
        ctx.fillStyle = d.sway > 3 ? '#e8e4f2' : '#f2d06b';
        ctx.beginPath();
        ctx.arc(d.x, d.y - 3, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(120,120,120,0.5)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ground builds first, then everything with a y, painted back to front.
    for (const b of state.builds) if (b.kind === BUILD_SNARE) drawSnare(ctx, b);
    const actors = [];
    for (const n of state.nodes) actors.push({ y: n.y, draw: () => (n.kind === NODE_TREE ? drawTree(ctx, n, state.time) : n.kind === NODE_ROCK ? drawRock(ctx, n) : drawBush(ctx, n, state.time)) });
    for (const b of state.builds) {
      if (b.kind === BUILD_CAMPFIRE) actors.push({ y: b.y, draw: () => drawCampfire(ctx, b, state.time) });
      if (b.kind === BUILD_WALL) actors.push({ y: b.y, draw: () => drawWall(ctx, b) });
    }
    actors.push({ y: p.y, draw: () => drawPlayer(ctx, state) });
    for (const s of state.shades) actors.push({ y: s.y, draw: () => drawShade(ctx, s, state.time) });
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) a.draw();

    // Pickup floaters.
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.fillStyle = `rgba(255,255,255,${Math.max(0, 1 - f.t / 1.15)})`;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.textAlign = 'left';
    ctx.restore();

    // Night and the warm ends of the day. The darkness is painted as three stacked
    // even-odd fills — the screen rect with a circle cut out around each light — so the
    // dark steps down in rings toward a fire instead of ending at a hard edge. Plain
    // source-over fills only: no composite tricks, so every canvas paints it the same.
    const dark = darkness(state.tod);
    if (dark > 0.01) {
      const lights = [];
      for (const b of state.builds) {
        if (b.kind === BUILD_CAMPFIRE) lights.push({ x: b.x - camPos.x, y: b.y - camPos.y, r: 185 + Math.sin(state.time * 9 + b.x) * 10 });
      }
      // The survivor's own small light joins only when it stands clear of a fire's pool:
      // two cut circles that overlap would leave a dark lens between them under even-odd.
      const px = p.x - camPos.x;
      const py = p.y - camPos.y;
      if (lights.every((l) => Math.sqrt((l.x - px) ** 2 + (l.y - py) ** 2) > (l.r + 88) * 0.8)) {
        lights.push({ x: px, y: py, r: 88 });
      }
      const rings = [
        { scale: 1, alpha: dark * 0.42 },
        { scale: 0.78, alpha: dark * 0.4 },
        { scale: 0.56, alpha: dark * 0.38 },
        { scale: 0.36, alpha: dark * 0.36 },
      ];
      for (const ring of rings) {
        ctx.fillStyle = `rgba(9,10,34,${ring.alpha})`;
        ctx.beginPath();
        ctx.rect(0, 0, viewW, viewH);
        for (const light of lights) {
          ctx.moveTo(light.x + light.r * ring.scale, light.y);
          ctx.arc(light.x, light.y, light.r * ring.scale, 0, Math.PI * 2);
        }
        ctx.fill('evenodd');
      }
      // Warm spill over the dark: firelight is orange, not just less blue.
      for (const b of state.builds) {
        if (b.kind !== BUILD_CAMPFIRE) continue;
        const sx = b.x - camPos.x;
        const sy = b.y - camPos.y;
        const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 130);
        glow.addColorStop(0, 'rgba(255,150,50,0.20)');
        glow.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, sy, 130, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (state.tod >= PHASE.duskStart && state.tod < PHASE.nightStart) {
      ctx.fillStyle = `rgba(255,120,40,${0.16 * ((state.tod - PHASE.duskStart) / (PHASE.nightStart - PHASE.duskStart))})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(ctx, state, world);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8,8,16,0.55)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = '#fff';
      ctx.font = `700 34px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', viewW / 2, viewH / 2);
      ctx.font = `500 15px ${FONT}`;
      ctx.fillText('P or Enter to keep going', viewW / 2, viewH / 2 + 30);
      ctx.textAlign = 'left';
    }
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(8,10,18,0.42)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd94d';
      ctx.font = `700 64px ${FONT_DISPLAY}`;
      ctx.fillText('DUSKVALE', viewW / 2, viewH * 0.3);
      ctx.fillStyle = '#fff';
      ctx.font = `500 17px ${FONT}`;
      ctx.fillText('One island. One survivor. The shades come with the dark.', viewW / 2, viewH * 0.3 + 36);
      ctx.font = `500 14.5px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText('Gather wood, stone and berries by day. Raise a campfire before night —', viewW / 2, viewH * 0.3 + 78);
      ctx.fillText('its light is the only thing the shades fear. Eat, build, last the nights.', viewW / 2, viewH * 0.3 + 100);
      ctx.fillStyle = '#ffd94d';
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText('Press ENTER or click to begin', viewW / 2, viewH * 0.3 + 148);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = `500 12.5px ${FONT}`;
      ctx.fillText('WASD / arrows move · E gather · Q eat · 1/2/3 choose · F build · mouse click walks', viewW / 2, viewH * 0.3 + 174);
      if (best && best.days > 0) {
        ctx.fillText(`Best so far: ${best.days} ${best.days === 1 ? 'day' : 'days'} survived`, viewW / 2, viewH * 0.3 + 200);
      }
      ctx.textAlign = 'left';
    }
    if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(8,6,14,0.62)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e8e4d0';
      ctx.font = `700 44px ${FONT_DISPLAY}`;
      ctx.fillText('THE VALE PREVAILS', viewW / 2, viewH * 0.34);
      ctx.fillStyle = '#fff';
      ctx.font = `500 16px ${FONT}`;
      ctx.fillText(`You lasted ${state.day} ${state.day === 1 ? 'day' : 'days'} on the island.`, viewW / 2, viewH * 0.34 + 40);
      ctx.font = `500 14.5px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(`Gathered ${state.gathered} · Built ${state.builtCount} · Shades snared ${state.kills}`, viewW / 2, viewH * 0.34 + 68);
      ctx.fillStyle = '#ffd94d';
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText('Press ENTER to try another dawn', viewW / 2, viewH * 0.34 + 108);
      ctx.textAlign = 'left';
    }
  }

  return { draw, camera: () => camPos };
}
