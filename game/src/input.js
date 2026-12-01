// Keyboard and mouse, read as the simulation needs them: a held direction and held gather
// key sampled every step, and one-press actions (eat, build, choose, confirm, pause) queued
// as edges so a fast tap between frames is never lost. Clicks are reported in page pixels;
// main.js turns them into world targets through the renderer's camera.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const SELECT_KEYS = { Digit1: 'campfire', Digit2: 'wall', Digit3: 'snare' };

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let eatEdge = false;
  let buildEdge = false;
  let selectEdge = null;
  let clickPoint = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      return;
    }
    held.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyQ') eatEdge = true;
    if (event.code === 'KeyF') buildEdge = true;
    if (SELECT_KEYS[event.code]) selectEdge = SELECT_KEYS[event.code];
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    clickPoint = { x: event.clientX, y: event.clientY };
  });

  return {
    direction() {
      let x = 0;
      let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      return { x, y };
    },
    gathering() {
      return held.has('KeyE');
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The one-press controls since the last step, consumed by reading them. */
    takeEdges() {
      const edges = { eat: eatEdge, build: buildEdge, select: selectEdge };
      eatEdge = false;
      buildEdge = false;
      selectEdge = null;
      return edges;
    },
    takeClick() {
      const point = clickPoint;
      clickPoint = null;
      return point;
    },
  };
}
