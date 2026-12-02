// Box Movers: pure game rules, shared by the game and the level solver.
//
// Map legend
//   #  wall               .  floor             (space) outside the building
//   V  van (deposit)      A  mover one         B  mover two
//   b  box                H  piano (needs both movers pushing in a line)
//   T  table              P  plant             C  cabinet      (fixed obstacles)

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OBSTACLES = 'TPC';

function parseLevel(def) {
  const rows = def.map;
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const tiles = [];
  const men = [null, null];
  const boxes = [];
  let id = 0;
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const c = rows[y][x] || ' ';
      if (c === 'A' || c === 'B') {
        men[c === 'A' ? 0 : 1] = { x, y };
        row.push('.');
      } else if (c === 'b' || c === 'H') {
        boxes.push({ id: id++, x, y, heavy: c === 'H' });
        row.push('.');
      } else {
        row.push(c);
      }
    }
    tiles.push(row);
  }
  if (!men[0] || !men[1]) throw new Error(`Level "${def.name}" needs both A and B`);
  return {
    w,
    h,
    tiles,
    start: { men, boxes, active: 0, moves: 0 },
  };
}

function tileAt(level, x, y) {
  if (y < 0 || y >= level.h || x < 0 || x >= level.w) return ' ';
  return level.tiles[y][x];
}

function isFloor(level, x, y) {
  return tileAt(level, x, y) === '.';
}

function isVan(level, x, y) {
  return tileAt(level, x, y) === 'V';
}

function boxAt(state, x, y) {
  return state.boxes.find((b) => b.x === x && b.y === y) || null;
}

function manAt(state, x, y) {
  return state.men.findIndex((m) => m.x === x && m.y === y);
}

function cloneState(s) {
  return {
    men: s.men.map((m) => ({ ...m })),
    boxes: s.boxes.map((b) => ({ ...b })),
    active: s.active,
    moves: s.moves,
  };
}

// Try to move mover `who` one step in `dirName`.
// Returns { state, events } on success or { state: null, reason } when blocked.
// Events: { type: 'walk' } | { type: 'push', box, heavy } | { type: 'deposit', box }
function step(level, state, who, dirName) {
  const d = DIRS[dirName];
  const me = state.men[who];
  const other = state.men[1 - who];
  const tx = me.x + d.x;
  const ty = me.y + d.y;

  if (other.x === tx && other.y === ty) return { state: null, reason: 'mover' };

  const box = boxAt(state, tx, ty);
  if (!box) {
    if (!isFloor(level, tx, ty)) return { state: null, reason: 'wall' };
    const next = cloneState(state);
    next.men[who] = { x: tx, y: ty };
    next.moves++;
    return { state: next, events: [{ type: 'walk' }] };
  }

  // Pianos only budge when the other mover is directly behind, pushing too.
  if (box.heavy) {
    const behind = other.x === me.x - d.x && other.y === me.y - d.y;
    if (!behind) return { state: null, reason: 'heavy' };
  }

  const bx = tx + d.x;
  const by = ty + d.y;
  const blockedByThing = boxAt(state, bx, by) || manAt(state, bx, by) !== -1;
  const intoVan = isVan(level, bx, by);
  if (blockedByThing || (!intoVan && !isFloor(level, bx, by))) {
    return { state: null, reason: 'stuck' };
  }

  const next = cloneState(state);
  const events = [];
  if (intoVan) {
    next.boxes = next.boxes.filter((b) => b.id !== box.id);
    events.push({ type: 'deposit', box: { ...box, x: bx, y: by } });
  } else {
    const nb = next.boxes.find((b) => b.id === box.id);
    nb.x = bx;
    nb.y = by;
    events.push({ type: 'push', box: nb, heavy: box.heavy });
  }
  next.men[who] = { x: tx, y: ty };
  if (box.heavy) next.men[1 - who] = { x: me.x, y: me.y };
  next.moves++;
  return { state: next, events };
}

function isWon(state) {
  return state.boxes.length === 0;
}

const Engine = { DIRS, OBSTACLES, parseLevel, tileAt, isFloor, isVan, boxAt, manAt, step, isWon, cloneState };
