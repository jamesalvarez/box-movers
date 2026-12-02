// Exact breadth-first solver for Box Movers levels.
// States are packed into short strings so tens of millions fit in memory; the visited set is
// sharded because a single JS Set tops out near 16.7M entries. The rules are re-implemented
// on packed integers for speed and cross-checked against src/engine.js by checkAgainstEngine().
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = ['src/engine.js', 'src/levels.js'].map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
export const { Engine, LEVELS } = new Function(`${src}\nreturn { Engine, LEVELS };`)();

const DIRNAMES = ['up', 'down', 'left', 'right'];

function compile(def) {
  const level = Engine.parseLevel(def);
  const W = level.w;
  const N = level.w * level.h;
  const floor = new Uint8Array(N);
  const van = new Uint8Array(N);
  for (let y = 0; y < level.h; y++)
    for (let x = 0; x < level.w; x++) {
      floor[y * W + x] = Engine.isFloor(level, x, y) ? 1 : 0;
      van[y * W + x] = Engine.isVan(level, x, y) ? 1 : 0;
    }
  const deltas = DIRNAMES.map((d) => Engine.DIRS[d].y * W + Engine.DIRS[d].x);
  const s = level.start;
  const pack = (st) => [st.men[0].y * W + st.men[0].x, st.men[1].y * W + st.men[1].x, ...st.boxes.map((b) => (b.y * W + b.x) * 2 + (b.heavy ? 1 : 0)).sort((p, q) => p - q)];
  return { level, W, floor, van, deltas, start: pack(s), pack };
}

// Returns the packed successor or null. Mirrors Engine.step.
function fastStep(c, st, who, di) {
  const d = c.deltas[di];
  const me = st[who];
  const other = st[1 - who];
  const t = me + d;
  if (t === other) return null;
  let bi = -1;
  for (let i = 2; i < st.length; i++) if (st[i] >> 1 === t) { bi = i; break; }
  if (bi === -1) {
    if (!c.floor[t]) return null;
    const n = st.slice();
    n[who] = t;
    return n;
  }
  const heavy = st[bi] & 1;
  if (heavy && other !== me - d) return null;
  const b2 = t + d;
  if (b2 === other) return null;
  for (let i = 2; i < st.length; i++) if (st[i] >> 1 === b2) return null;
  const intoVan = c.van[b2];
  if (!intoVan && !c.floor[b2]) return null;
  const n = st.slice();
  n[who] = t;
  if (heavy) n[1 - who] = me;
  if (intoVan) n.splice(bi, 1);
  else {
    n[bi] = b2 * 2 + heavy;
    const boxes = n.slice(2).sort((p, q) => p - q);
    n.length = 2;
    n.push(...boxes);
  }
  return n;
}

const keyOf = (st) => String.fromCharCode(...st);

class ShardedSet {
  constructor(n = 64) {
    this.shards = Array.from({ length: n }, () => new Set());
    this.size = 0;
  }
  // returns true if newly added
  add(k) {
    const s = this.shards[(k.charCodeAt(0) * 31 + k.charCodeAt(1)) & 63];
    if (s.has(k)) return false;
    s.add(k);
    this.size++;
    return true;
  }
}

export function solve(def, { movers = [0, 1], limit = 60_000_000 } = {}) {
  const c = compile(def);
  const seen = new ShardedSet();
  seen.add(keyOf(c.start));
  let frontier = [c.start];
  let depth = 0;
  while (frontier.length) {
    const next = [];
    for (const st of frontier) {
      for (const who of movers) {
        for (let di = 0; di < 4; di++) {
          const n = fastStep(c, st, who, di);
          if (!n) continue;
          if (n.length === 2) return { moves: depth + 1, states: seen.size };
          if (seen.add(keyOf(n))) next.push(n);
        }
      }
    }
    if (seen.size > limit) return { moves: null, states: seen.size, aborted: true };
    frontier = next;
    depth++;
  }
  return { moves: null, states: seen.size };
}

// Random play through both rule implementations; throws if they ever disagree.
export function checkAgainstEngine(def, steps = 4000) {
  const c = compile(def);
  let state = Engine.cloneState(c.level.start);
  for (let i = 0; i < steps; i++) {
    const who = Math.random() < 0.5 ? 0 : 1;
    const di = Math.floor(Math.random() * 4);
    const fast = fastStep(c, c.pack(state), who, di);
    const r = Engine.step(c.level, state, who, DIRNAMES[di]);
    const slow = r.state ? c.pack(r.state) : null;
    if (JSON.stringify(fast) !== JSON.stringify(slow)) throw new Error(`Rule mismatch in "${def.name}" at step ${i}`);
    if (r.state) state = r.state;
    if (Engine.isWon(state)) state = Engine.cloneState(c.level.start);
  }
}

export function describe(def) {
  const t = Date.now();
  checkAgainstEngine(def);
  const r = solve(def);
  const soloA = solve(def, { movers: [0] }).moves !== null;
  const soloB = solve(def, { movers: [1] }).moves !== null;
  return { ...r, soloA, soloB, ms: Date.now() - t };
}

// Weighted A*: finds *a* solution fast on rooms too big for exhaustive search.
// The move count is an upper bound, not necessarily the minimum.
export function solveQuick(def, { weight = 3, limit = 8_000_000 } = {}) {
  const c = compile(def);
  const W = c.W;
  const vans = [];
  c.van.forEach((v, i) => v && vans.push(i));
  const h = (st) => {
    let s = 0;
    for (let i = 2; i < st.length; i++) {
      const p = st[i] >> 1;
      let best = Infinity;
      for (const v of vans) best = Math.min(best, Math.abs((p % W) - (v % W)) + Math.abs(((p / W) | 0) - ((v / W) | 0)));
      s += best * ((st[i] & 1) ? 2 : 1);
    }
    return s;
  };
  const buckets = [];
  let minF = 0;
  const push = (f, item) => ((buckets[Math.round(f)] ||= []).push(item));
  const seen = new ShardedSet();
  seen.add(keyOf(c.start));
  push(weight * h(c.start), [c.start, 0]);
  let n = 0;
  for (;;) {
    while (minF < buckets.length && !(buckets[minF] && buckets[minF].length)) minF++;
    if (minF >= buckets.length) return { moves: null, states: seen.size };
    const [st, g] = buckets[minF].pop();
    if (++n > limit) return { moves: null, states: seen.size, aborted: true };
    for (let who = 0; who < 2; who++)
      for (let di = 0; di < 4; di++) {
        const nx = fastStep(c, st, who, di);
        if (!nx) continue;
        if (nx.length === 2) return { moves: g + 1, states: seen.size, quick: true };
        if (!seen.add(keyOf(nx))) continue;
        const f = g + 1 + weight * h(nx);
        push(f, [nx, g + 1]);
        if (Math.round(f) < minF) minF = Math.round(f);
      }
  }
}
