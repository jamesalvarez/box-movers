/*! Box Movers: a two-mover box pushing puzzle. Drop in with <script src="box-movers.js"></script> and <box-movers></box-movers>. */
(function () {
'use strict';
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

// Each job: a name, a one-line hint, a par and a map (legend in engine.js).
// Par is the fewest moves, proved by `node tools/solve.mjs`. Jobs marked `quick` are too big for
// the exhaustive search, so their par is the best solution the quick search found (a target to beat).
const LEVELS = [
  {
    name: 'First Load',
    hint: 'Walk into a box to push it. Shove every box into the van.',
    par: 22,
    map: [
      '###########    ',
      '#.........#    ',
      '#.A..b.....VV  ',
      '#....b....#VV  ',
      '#.B.......#    ',
      '###########    ',
    ],
  },
  {
    name: 'Back Room',
    hint: 'Press Space or tap a mover to swap who you are steering.',
    par: 26,
    map: [
      '#############   ',
      '#...#.......#   ',
      '#.B.b...A....VV ',
      '#...#.......#VV ',
      '#####..b....#   ',
      '    #.......#   ',
      '    #########   ',
    ],
  },
  {
    name: 'The Piano',
    hint: 'Pianos need both of you: line up one behind the other and push.',
    par: 28,
    map: [
      '############   ',
      '#..........#   ',
      '#.BA..H.....VV ',
      '#...b......#VV ',
      '#..........#   ',
      '############   ',
    ],
  },
  {
    name: 'Furnished Flat',
    hint: 'Tables and plants stay put. Mind what you leave in the way.',
    par: 36,
    map: [
      '##########   ',
      '#........#   ',
      '#.A.T..b.#   ',
      '#.B.H.....VV ',
      '#..b..P..#VV ',
      '#........#   ',
      '##########   ',
    ],
  },
  {
    name: 'Narrow Hall',
    hint: 'The van is round the other side today.',
    par: 36,
    map: [
      '  #########',
      '  #.A.#...#',
      'VV..H.b.B.#',
      'VV#...#.b.#',
      '  #.......#',
      '  #########',
    ],
  },
  {
    name: 'Upstairs',
    hint: 'A piano can only go down if you both have room above it.',
    par: 60,
    quick: true,
    map: [
      '  #########',
      '  #A..P...#',
      '  #.......#',
      '  #B.b.H..#',
      '  #...H...#',
      '  #.b...T.#',
      '  ####.####',
      '     VV    ',
      '     VV    ',
    ],
  },
  {
    name: 'Office Move',
    hint: 'Undo (Z) is free. Restart (R) is too.',
    par: 90,
    quick: true,
    map: [
      '############    ',
      '#A...#.....#    ',
      '#.b..T..b..#    ',
      '#..#...H......VV',
      '#B.b...#...#VV  ',
      '#....P.....#    ',
      '############    ',
    ],
  },
  {
    name: 'Duet',
    hint: 'Two pianos, one doorway. Which goes first?',
    par: 101,
    quick: true,
    map: [
      '##############   ',
      '#....#.......#   ',
      '#.AB.H..H......VV',
      '#....#.bb....#VV ',
      '#............#   ',
      '##############   ',
    ],
  },
];

if (typeof window === 'undefined' || !window.customElements) return;
// <box-movers> custom element: rendering, input, sound and progress.

const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,200..800&display=swap';
const FONT = "'Bricolage Grotesque', 'Franklin Gothic Medium', 'Avenir Next Condensed', sans-serif";
const SAVE_KEY = 'box-movers-progress-v1';

const C = {
  ink: '#231d18',
  paper: '#f6f0e1',
  kraft: '#c8955a',
  kraftDark: '#8f6233',
  kraftLight: '#ddb07a',
  tape: '#ecd9aa',
  floor: '#dcbf92',
  floorLine: '#c7a674',
  floorSeam: '#bf9b68',
  pavement: '#8b8276',
  pavementDot: '#7d7469',
  wall: '#2b241f',
  wallEdge: '#4a3f36',
  orange: '#e8571f',
  teal: '#1d7471',
  vanBody: '#f2ede2',
  vanShade: '#d9d1c1',
  cargo: '#4a3f37',
  cargoRib: '#5c4f45',
  glass: '#2f3c45',
  piano: '#1e1a17',
  pianoSheen: '#3a332d',
  wood: '#8d5b31',
  woodTop: '#a66e3d',
  leaf: '#3f7d3a',
  leafLight: '#62a352',
  pot: '#b5562f',
};

const MOVERS = [
  { name: 'Mover one', color: C.orange, skin: '#e9b48a' },
  { name: 'Mover two', color: C.teal, skin: '#9a6744' },
];

const TEMPLATE = `
<style>
  :host {
    --ink: ${C.ink};
    --paper: ${C.paper};
    --kraft: ${C.kraft};
    --kraft-dark: ${C.kraftDark};
    --orange: ${C.orange};
    --teal: ${C.teal};
    display: block;
    max-width: 920px;
    margin: 0 auto;
    font-family: ${FONT};
    color: var(--ink);
    outline: none;
    -webkit-tap-highlight-color: transparent;
  }
  * { box-sizing: border-box; }
  .card {
    position: relative;
    padding: 16px;
    border-radius: 8px;
    background:
      radial-gradient(120% 80% at 15% 0%, rgba(255,255,255,.22), transparent 60%),
      radial-gradient(90% 70% at 100% 100%, rgba(80,45,10,.25), transparent 70%),
      repeating-linear-gradient(90deg, rgba(120,75,30,.10) 0 3px, rgba(255,240,210,.06) 3px 6px),
      var(--kraft);
    box-shadow: 0 1px 0 rgba(255,255,255,.35) inset, 0 12px 32px -12px rgba(35,29,24,.55);
  }
  :host(:focus-visible) .card { box-shadow: 0 0 0 3px var(--ink), 0 12px 32px -12px rgba(35,29,24,.55); }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    justify-content: space-between;
    gap: 8px 16px;
    margin-bottom: 16px;
  }
  .brand { display: flex; flex-direction: column; justify-content: flex-end; }
  .brand .tag {
    font-weight: 200;
    font-size: 11px;
    letter-spacing: .32em;
    text-transform: uppercase;
  }
  .brand h1 {
    margin: 0;
    font-weight: 800;
    font-size: clamp(30px, 6vw, 52px);
    line-height: .86;
    letter-spacing: -.03em;
    text-transform: uppercase;
  }
  .brand h1 span { color: var(--paper); -webkit-text-stroke: 2px var(--ink); paint-order: stroke; }
  .label {
    display: grid;
    grid-template-columns: repeat(3, auto);
    background: var(--paper);
    border: 2px solid var(--ink);
    border-radius: 4px;
    min-width: min(100%, 360px);
    box-shadow: 3px 3px 0 var(--ink);
  }
  .label > div { padding: 4px 8px; border-right: 2px solid var(--ink); }
  .label > div:last-child { border-right: 0; }
  .label .row { grid-column: 1 / -1; display: flex; align-items: baseline; gap: 8px; border-right: 0; border-bottom: 2px solid var(--ink); }
  .k { display: block; font-size: 10px; font-weight: 600; letter-spacing: .2em; text-transform: uppercase; opacity: .7; }
  .v { font-weight: 800; font-size: 22px; font-variant-numeric: tabular-nums; line-height: 1.05; }
  .job-name { font-weight: 800; font-size: 18px; text-transform: uppercase; letter-spacing: -.01em; }
  .stage {
    position: relative;
    border: 2px solid var(--ink);
    border-radius: 4px;
    overflow: hidden;
    background: ${C.pavement};
    display: flex;
    justify-content: center;
  }
  canvas { display: block; touch-action: none; cursor: pointer; }
  .hint {
    margin: 8px 0 0;
    min-height: 1.3em;
    font-size: 14px;
    font-weight: 500;
  }
  .hint b { font-weight: 800; text-transform: uppercase; letter-spacing: .08em; font-size: 11px; margin-right: 8px; }
  .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin-top: 16px; }
  .group { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  button {
    font: inherit;
    font-weight: 700;
    font-size: 13px;
    letter-spacing: .04em;
    text-transform: uppercase;
    color: var(--ink);
    background: var(--paper);
    border: 2px solid var(--ink);
    border-radius: 4px;
    padding: 8px 12px;
    min-height: 40px;
    cursor: pointer;
    touch-action: manipulation;
    box-shadow: 2px 2px 0 var(--ink);
    transition: transform .06s, box-shadow .06s, background .15s;
  }
  button:hover { background: #fffaf0; }
  button:active { transform: translate(2px, 2px); box-shadow: 0 0 0 var(--ink); }
  button:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
  button:disabled { opacity: .4; cursor: not-allowed; box-shadow: none; transform: none; }
  button kbd { font: inherit; font-weight: 200; opacity: .75; margin-left: 4px; }
  .mover { display: inline-flex; align-items: center; gap: 8px; }
  .mover i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--ink); display: inline-block; }
  .mover[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
  .mover[aria-pressed="true"] i { border-color: var(--paper); }
  .jobs { display: flex; flex-wrap: wrap; gap: 4px; }
  .jobs button { min-width: 40px; padding: 4px 6px; min-height: 40px; font-size: 13px; line-height: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; background: var(--kraft); }
  .jobs button small { font-size: 9px; letter-spacing: 0; font-weight: 800; }
  .jobs button.done { background: var(--paper); }
  .jobs button[aria-current="true"] { background: var(--ink); color: var(--paper); }
  .dpad { display: none; grid-template-columns: repeat(3, 48px); grid-template-rows: repeat(2, 48px); gap: 4px; margin: 16px auto 0; width: max-content; }
  .dpad button { padding: 0; font-size: 20px; min-height: 48px; }
  .dpad .up { grid-column: 2; }
  .dpad .left { grid-column: 1; grid-row: 2; }
  .dpad .down { grid-column: 2; grid-row: 2; }
  .dpad .right { grid-column: 3; grid-row: 2; }
  :host([touch]) .dpad, :host([dpad]) .dpad { display: grid; }
  :host([touch]) .keys { display: none; }
  .overlay {
    position: absolute; inset: 0;
    display: grid; place-items: center;
    background: rgba(35,29,24,.45);
    opacity: 0; pointer-events: none;
    transition: opacity .25s;
  }
  .overlay.show { opacity: 1; pointer-events: auto; }
  .slip {
    position: relative;
    background: var(--paper);
    border: 2px solid var(--ink);
    border-radius: 4px;
    padding: 24px 24px 16px;
    width: min(88%, 340px);
    box-shadow: 4px 4px 0 var(--ink);
    transform: translateY(16px) rotate(-1.5deg);
    transition: transform .35s cubic-bezier(.2,1.4,.4,1);
  }
  .overlay.show .slip { transform: translateY(0) rotate(-1.5deg); }
  .stamp {
    position: absolute; top: -18px; right: -10px;
    font-weight: 800; font-size: 26px; letter-spacing: .06em;
    color: var(--orange);
    border: 3px solid var(--orange);
    border-radius: 6px;
    padding: 0 8px;
    background: var(--paper);
    transform: rotate(9deg) scale(1.8);
    opacity: 0;
    transition: transform .3s cubic-bezier(.3,1.6,.5,1) .2s, opacity .1s .2s;
  }
  .overlay.show .stamp { transform: rotate(9deg) scale(1); opacity: 1; }
  .slip h2 { margin: 0 0 4px; font-weight: 800; font-size: 28px; text-transform: uppercase; letter-spacing: -.02em; line-height: 1; }
  .slip p { margin: 0 0 16px; font-size: 15px; }
  .stars { font-size: 28px; letter-spacing: 4px; margin-bottom: 8px; }
  .stars .off { opacity: .2; }
  .slip .group { justify-content: flex-end; }
  .primary { background: var(--orange); color: var(--paper); }
  .primary:hover { background: #f06a33; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
<div class="card" part="card">
  <header>
    <div class="brand">
      <span class="tag">Two movers &middot; one van</span>
      <h1>Box <span>Movers</span></h1>
    </div>
    <div class="label" aria-label="Job sheet">
      <div class="row"><span class="k">Job <span data-ref="jobNo"></span></span><span class="job-name" data-ref="jobName"></span></div>
      <div><span class="k">Boxes left</span><span class="v" data-ref="left">0</span></div>
      <div><span class="k">Moves</span><span class="v" data-ref="moves">0</span></div>
      <div><span class="k" data-ref="parLabel">Par</span><span class="v" data-ref="par">0</span></div>
    </div>
  </header>
  <div class="stage" data-ref="stage">
    <canvas data-ref="canvas" role="img" aria-label="Game board"></canvas>
    <div class="overlay" data-ref="overlay" role="dialog" aria-modal="false" aria-labelledby="done-title">
      <div class="slip">
        <div class="stamp" aria-hidden="true">DELIVERED</div>
        <div class="stars" data-ref="stars" aria-hidden="true"></div>
        <h2 id="done-title" data-ref="doneTitle">Job done</h2>
        <p data-ref="doneText"></p>
        <div class="group">
          <button data-act="replay">Again</button>
          <button class="primary" data-act="next" data-ref="nextBtn">Next job</button>
        </div>
      </div>
    </div>
  </div>
  <p class="hint" data-ref="hint"></p>
  <div class="sr" aria-live="polite" data-ref="live"></div>
  <div class="dpad" aria-label="Direction pad">
    <button class="up" data-dir="up" aria-label="Up">&#9650;</button>
    <button class="left" data-dir="left" aria-label="Left">&#9664;</button>
    <button class="down" data-dir="down" aria-label="Down">&#9660;</button>
    <button class="right" data-dir="right" aria-label="Right">&#9654;</button>
  </div>
  <div class="bar">
    <div class="group">
      <button class="mover" data-act="pick0" aria-pressed="true"><i style="background:${C.orange}"></i>Mover 1</button>
      <button class="mover" data-act="pick1" aria-pressed="false"><i style="background:${C.teal}"></i>Mover 2</button>
      <button data-act="swap">Swap<kbd class="keys">Space</kbd></button>
    </div>
    <div class="group">
      <button data-act="undo" data-ref="undoBtn">Undo<kbd class="keys">Z</kbd></button>
      <button data-act="restart">Restart<kbd class="keys">R</kbd></button>
      <button data-act="sound" data-ref="soundBtn" aria-pressed="true">Sound on</button>
    </div>
  </div>
  <div class="bar">
    <div class="jobs" data-ref="jobs" aria-label="Jobs"></div>
  </div>
</div>
`;

function injectFont() {
  if (typeof document === 'undefined' || document.querySelector('link[data-box-movers-font]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_HREF;
  link.dataset.boxMoversFont = '';
  document.head.appendChild(link);
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Tiny synth so the game has sound without any audio files.
class Sfx {
  constructor() {
    this.on = true;
    this.ctx = null;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(freq, dur, { type = 'square', vol = 0.06, slide = 0, delay = 0 } = {}) {
    if (!this.on) return;
    const ac = this.ensure();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  step() { this.tone(180, 0.04, { type: 'triangle', vol: 0.03 }); }
  push(heavy) { this.tone(heavy ? 70 : 110, heavy ? 0.16 : 0.09, { type: 'sawtooth', vol: heavy ? 0.06 : 0.04, slide: -30 }); }
  bump() { this.tone(90, 0.07, { type: 'square', vol: 0.03, slide: -20 }); }
  deposit() {
    this.tone(140, 0.12, { type: 'triangle', vol: 0.09, slide: -60 });
    this.tone(660, 0.1, { type: 'square', vol: 0.035, delay: 0.06 });
    this.tone(990, 0.14, { type: 'square', vol: 0.03, delay: 0.12 });
  }
  swap() { this.tone(520, 0.05, { type: 'triangle', vol: 0.04 }); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, { type: 'square', vol: 0.04, delay: i * 0.09 })); }
}

class BoxMovers extends HTMLElement {
  static get observedAttributes() {
    return ['level'];
  }

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = TEMPLATE;
    this.ref = {};
    this.root.querySelectorAll('[data-ref]').forEach((el) => (this.ref[el.dataset.ref] = el));
    this.ctx = this.ref.canvas.getContext('2d');
    this.levels = LEVELS;
    this.sfx = new Sfx();
    this.progress = this.loadProgress();
    this.anim = { men: [], boxes: new Map(), ghosts: [], bubbles: [], dust: [], nudge: [{ x: 0, y: 0 }, { x: 0, y: 0 }], vanBump: 0 };
    this.facing = ['right', 'right'];
    this.last = 0;
    this.visible = true;
    this.won = false;
  }

  connectedCallback() {
    injectFont();
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    const coarse = window.matchMedia && window.matchMedia('(any-pointer: coarse)').matches;
    if (coarse || navigator.maxTouchPoints > 0) this.setAttribute('touch', '');
    const custom = this.querySelector('script[type="application/json"]');
    if (custom) {
      try {
        const parsed = JSON.parse(custom.textContent);
        if (Array.isArray(parsed) && parsed.length) this.levels = parsed;
      } catch (e) {
        console.warn('box-movers: could not read custom levels', e);
      }
    }
    if (this.getAttribute('sound') === 'off') this.setSound(false);
    this.bind();
    this.buildJobs();
    const start = Number(this.getAttribute('level')) || this.progress.current || 1;
    this.load(Math.min(Math.max(start, 1), this.levels.length) - 1);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.ref.stage);
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting));
      this.io.observe(this);
    }
    if (document.fonts) document.fonts.ready.then(() => this.resize());
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.raf);
    this.ro && this.ro.disconnect();
    this.io && this.io.disconnect();
    this.removeEventListener('keydown', this.onKey);
  }

  attributeChangedCallback(name, oldV, newV) {
    if (name === 'level' && this.level && oldV !== newV && newV) this.load(Number(newV) - 1);
  }

  // ---------- progress ----------
  loadProgress() {
    try {
      return JSON.parse(localStorage.getItem(SAVE_KEY)) || { best: {}, current: 1 };
    } catch {
      return { best: {}, current: 1 };
    }
  }
  saveProgress() {
    if (this.hasAttribute('no-save')) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.progress));
    } catch {
      /* storage blocked in some embeds; progress just won't persist */
    }
  }
  unlocked(i) {
    return i === 0 || i === this.index || this.hasAttribute('all-unlocked') || this.progress.best[i - 1] != null || this.progress.best[i] != null;
  }
  stars(i, moves) {
    const par = this.levels[i].par || moves;
    return moves <= par ? 3 : moves <= Math.ceil(par * 1.5) ? 2 : 1;
  }

  // ---------- setup ----------
  bind() {
    this.onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      const dir = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' }[k];
      if (this.won && (k === 'enter' || k === 'n')) { e.preventDefault(); this.next(); return; }
      if (dir) { e.preventDefault(); this.move(dir); }
      else if (k === ' ' || k === 'shift') { e.preventDefault(); this.swap(); }
      else if (k === '1' || k === '2') this.pick(Number(k) - 1);
      else if (k === 'z' || k === 'u' || k === 'backspace') { e.preventDefault(); this.undo(); }
      else if (k === 'r') this.restart();
    };
    this.addEventListener('keydown', this.onKey);

    this.root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.dir) this.move(b.dataset.dir);
      const act = b.dataset.act;
      if (act === 'swap') this.swap();
      if (act === 'pick0') this.pick(0);
      if (act === 'pick1') this.pick(1);
      if (act === 'undo') this.undo();
      if (act === 'restart') this.restart();
      if (act === 'sound') this.setSound(!this.sfx.on);
      if (act === 'next') this.next();
      if (act === 'replay') this.load(this.index);
      if (b.dataset.job != null) this.load(Number(b.dataset.job));
      if (!b.closest('.overlay')) this.focus({ preventScroll: true });
    });

    const cv = this.ref.canvas;
    let down = null;
    cv.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY };
      this.focus({ preventScroll: true });
    });
    cv.addEventListener('pointerup', (e) => {
      if (!down) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      down = null;
      if (Math.hypot(dx, dy) > 24) {
        this.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        return;
      }
      const t = this.toTile(e);
      const hit = this.state.men.findIndex((m) => m.x === t.x && m.y === t.y);
      if (hit !== -1) { this.pick(hit); return; }
      const me = this.state.men[this.state.active];
      const ddx = t.x - me.x;
      const ddy = t.y - me.y;
      if (!ddx && !ddy) return;
      this.move(Math.abs(ddx) >= Math.abs(ddy) ? (ddx > 0 ? 'right' : 'left') : ddy > 0 ? 'down' : 'up');
    });
  }

  buildJobs() {
    this.ref.jobs.innerHTML = this.levels
      .map((l, i) => `<button data-job="${i}" aria-label="Job ${i + 1}: ${l.name}">${i + 1}<small></small></button>`)
      .join('');
  }

  load(i) {
    this.index = i;
    this.def = this.levels[i];
    this.level = Engine.parseLevel(this.def);
    this.state = Engine.cloneState(this.level.start);
    this.history = [];
    this.won = false;
    this.facing = ['right', 'right'];
    this.progress.current = i + 1;
    this.saveProgress();
    this.van = this.computeVan();
    this.bounds = this.computeBounds();
    this.snapAnim(true);
    this.ref.overlay.classList.remove('show');
    this.ref.hint.innerHTML = `<b>Tip</b>${this.def.hint || ''}`;
    this.announce(`Job ${i + 1}: ${this.def.name}. ${this.state.boxes.length} items to load.`);
    this.resize();
    this.updateHud();
  }

  // The van's footprint: the V cells, which side is open to the building, and where the cab sits.
  computeVan() {
    const cells = [];
    for (let y = 0; y < this.level.h; y++)
      for (let x = 0; x < this.level.w; x++) if (this.level.tiles[y][x] === 'V') cells.push({ x, y });
    if (!cells.length) return null;
    const x0 = Math.min(...cells.map((c) => c.x));
    const x1 = Math.max(...cells.map((c) => c.x)) + 1;
    const y0 = Math.min(...cells.map((c) => c.y));
    const y1 = Math.max(...cells.map((c) => c.y)) + 1;
    const solid = (x, y) => !'V '.includes(Engine.tileAt(this.level, x, y));
    const sides = {
      left: cells.some((c) => c.x === x0 && solid(x0 - 1, c.y)),
      right: cells.some((c) => c.x === x1 - 1 && solid(x1, c.y)),
      up: cells.some((c) => c.y === y0 && solid(c.x, y0 - 1)),
      down: cells.some((c) => c.y === y1 - 1 && solid(c.x, y1)),
    };
    const open = Object.keys(sides).find((k) => sides[k]) || 'left';
    return { x0, x1, y0, y1, open, cells };
  }

  computeBounds() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let y = 0; y < this.level.h; y++)
      for (let x = 0; x < this.level.w; x++)
        if (this.level.tiles[y][x] !== ' ') {
          minX = Math.min(minX, x); minY = Math.min(minY, y);
          maxX = Math.max(maxX, x + 1); maxY = Math.max(maxY, y + 1);
        }
    if (this.van) {
      const b = this.vanBody();
      minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
    }
    const m = 0.4;
    return { x: minX - m, y: minY - m, w: maxX - minX + 2 * m, h: maxY - minY + 2 * m };
  }

  // Van body rectangle (tile units) including the cab, which sits opposite the open doors.
  vanBody() {
    const v = this.van;
    const cab = 1.15;
    const pad = 0.14;
    let x = v.x0 - pad, y = v.y0 - pad, w = v.x1 - v.x0 + 2 * pad, h = v.y1 - v.y0 + 2 * pad;
    if (v.open === 'left') { x += pad; w += cab - pad; }
    if (v.open === 'right') { x -= cab; w += cab - pad; }
    if (v.open === 'up') { y += pad; h += cab - pad; }
    if (v.open === 'down') { y -= cab; h += cab - pad; }
    return { x, y, w, h };
  }

  resize() {
    if (!this.level) return;
    const stage = this.ref.stage;
    const availW = stage.clientWidth || 600;
    const maxH = Math.max(240, Math.min(600, (window.innerHeight || 800) * 0.68));
    const b = this.bounds;
    const tile = Math.max(16, Math.floor(Math.min(availW / b.w, maxH / b.h, 72)));
    this.tile = tile;
    const cssW = Math.round(b.w * tile);
    const cssH = Math.round(b.h * tile);
    const dpr = window.devicePixelRatio || 1;
    const cv = this.ref.canvas;
    cv.style.width = cssW + 'px';
    cv.style.height = cssH + 'px';
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    this.dpr = dpr;
    this.dirty = true;
  }

  toTile(e) {
    const r = this.ref.canvas.getBoundingClientRect();
    const px = (e.clientX - r.left) / this.tile + this.bounds.x;
    const py = (e.clientY - r.top) / this.tile + this.bounds.y;
    return { x: Math.floor(px), y: Math.floor(py) };
  }

  // ---------- actions ----------
  move(dir) {
    if (this.won || !this.state) return;
    const who = this.state.active;
    const prev = this.state;
    this.facing[who] = dir;
    const r = Engine.step(this.level, prev, who, dir);
    if (!r.state) {
      const d = Engine.DIRS[dir];
      this.anim.nudge[who] = { x: d.x * 0.18, y: d.y * 0.18 };
      if (r.reason === 'heavy') {
        const me = prev.men[who];
        this.bubble(me.x + d.x, me.y + d.y, 'Need a hand!');
        this.announce('The piano needs both movers in a line.');
      }
      this.sfx.bump();
      return;
    }
    this.history.push({ state: prev, facing: [...this.facing] });
    if (this.history.length > 2000) this.history.shift();
    r.state.active = who;
    if (r.events.some((e) => e.heavy || (e.type === 'deposit' && e.box.heavy))) this.facing[1 - who] = dir;
    this.state = r.state;
    for (const ev of r.events) {
      if (ev.type === 'walk') this.sfx.step();
      if (ev.type === 'push') this.sfx.push(ev.heavy);
      if (ev.type === 'deposit') this.deposit(ev.box, dir);
    }
    this.updateHud();
    if (Engine.isWon(this.state)) this.finish();
  }

  deposit(box, dir) {
    const d = Engine.DIRS[dir];
    const from = this.anim.boxes.get(box.id) || { x: box.x - d.x, y: box.y - d.y };
    this.anim.ghosts.push({ box, from: { ...from }, to: { x: box.x + d.x * 0.35, y: box.y + d.y * 0.35 }, t: 0 });
    this.anim.boxes.delete(box.id);
    this.anim.vanBump = 1;
    for (let i = 0; i < 8; i++) {
      this.anim.dust.push({ x: box.x + 0.5, y: box.y + 0.5, vx: (Math.random() - 0.5) * 2.2, vy: (Math.random() - 0.5) * 2.2, life: 1 });
    }
    this.sfx.deposit();
    const left = this.state.boxes.length;
    this.announce(left ? `${box.heavy ? 'Piano' : 'Box'} loaded. ${left} to go.` : 'Last one in!');
  }

  swap() {
    this.pick(1 - this.state.active);
  }

  pick(i) {
    if (this.won || this.state.active === i) return;
    this.state.active = i;
    this.anim.pickPulse = 1;
    this.sfx.swap();
    this.announce(`${MOVERS[i].name} selected.`);
    this.updateHud();
  }

  undo() {
    if (!this.history.length) return;
    const h = this.history.pop();
    this.state = h.state;
    this.facing = h.facing;
    this.won = false;
    this.ref.overlay.classList.remove('show');
    this.anim.ghosts = [];
    this.sfx.swap();
    this.updateHud();
  }

  restart() {
    if (!this.state.moves) return;
    this.history.push({ state: this.state, facing: [...this.facing] });
    this.state = Engine.cloneState(this.level.start);
    this.facing = ['right', 'right'];
    this.won = false;
    this.ref.overlay.classList.remove('show');
    this.updateHud();
  }

  next() {
    if (this.index < this.levels.length - 1) this.load(this.index + 1);
    else this.ref.overlay.classList.remove('show');
  }

  setSound(on) {
    this.sfx.on = on;
    this.ref.soundBtn.textContent = on ? 'Sound on' : 'Sound off';
    this.ref.soundBtn.setAttribute('aria-pressed', String(on));
  }

  finish() {
    this.won = true;
    const moves = this.state.moves;
    const i = this.index;
    const prevBest = this.progress.best[i];
    if (prevBest == null || moves < prevBest) this.progress.best[i] = moves;
    this.saveProgress();
    this.buildJobState();
    const s = this.stars(i, moves);
    const last = i === this.levels.length - 1;
    this.ref.stars.innerHTML = [0, 1, 2].map((n) => `<span class="${n < s ? '' : 'off'}">&#9733;</span>`).join('');
    this.ref.doneTitle.textContent = last ? 'Every job done' : `Job ${i + 1} done`;
    const par = this.def.par;
    const word = this.def.quick ? 'the target' : 'par';
    const verdict = !par ? '' : moves < par ? ` That beats ${word} (${par}).` : moves === par ? ` Exactly ${word}.` : ` ${word[0].toUpperCase() + word.slice(1)} is ${par}.`;
    this.ref.doneText.textContent = `${this.def.name}: loaded in ${moves} moves.${verdict}` + (last ? ' The van is full. Time for a brew.' : '');
    this.ref.nextBtn.style.display = last ? 'none' : '';
    setTimeout(() => {
      if (!this.won) return;
      this.ref.overlay.classList.add('show');
      (last ? this.root.querySelector('[data-act="replay"]') : this.ref.nextBtn).focus({ preventScroll: true });
    }, 450);
    this.sfx.win();
    this.announce(`Job complete in ${moves} moves.`);
    this.dispatchEvent(new CustomEvent('levelcomplete', { bubbles: true, composed: true, detail: { level: i + 1, name: this.def.name, moves, par, stars: s } }));
  }

  updateHud() {
    const r = this.ref;
    r.jobNo.textContent = `${String(this.index + 1).padStart(2, '0')}/${String(this.levels.length).padStart(2, '0')}`;
    r.jobName.textContent = this.def.name;
    r.left.textContent = this.state.boxes.length;
    r.moves.textContent = this.state.moves;
    r.par.textContent = this.def.par || '–';
    r.parLabel.textContent = this.def.quick ? 'Target' : 'Par';
    r.undoBtn.disabled = !this.history.length;
    this.root.querySelectorAll('.mover').forEach((b, i) => b.setAttribute('aria-pressed', String(this.state.active === i)));
    this.buildJobState();
  }

  buildJobState() {
    this.ref.jobs.querySelectorAll('button').forEach((b, i) => {
      const best = this.progress.best[i];
      b.disabled = !this.unlocked(i);
      b.classList.toggle('done', best != null);
      b.setAttribute('aria-current', String(i === this.index));
      b.querySelector('small').textContent = best != null ? '★'.repeat(this.stars(i, best)) : '';
    });
  }

  announce(msg) {
    this.ref.live.textContent = msg;
  }

  bubble(x, y, text) {
    this.anim.bubbles = [{ x: x + 0.5, y, text, life: 1 }];
  }

  // ---------- animation ----------
  snapAnim(intro) {
    this.anim.men = this.state.men.map((m) => ({ x: m.x, y: m.y }));
    this.anim.boxes = new Map(this.state.boxes.map((b, i) => [b.id, { x: b.x, y: b.y, drop: intro ? 1 + i * 0.18 : 0 }]));
    this.anim.ghosts = [];
    this.anim.dust = [];
    this.anim.bubbles = [];
    this.anim.intro = intro ? 1 : 0;
  }

  frame(t) {
    this.raf = requestAnimationFrame((tt) => this.frame(tt));
    const dt = Math.min(0.05, (t - (this.last || t)) / 1000);
    this.last = t;
    if (!this.visible || !this.level) return;
    const a = this.anim;
    const k = 1 - Math.exp(-dt * 22);
    this.state.men.forEach((m, i) => {
      a.men[i].x += (m.x - a.men[i].x) * k;
      a.men[i].y += (m.y - a.men[i].y) * k;
      a.nudge[i].x *= 1 - Math.min(1, dt * 14);
      a.nudge[i].y *= 1 - Math.min(1, dt * 14);
    });
    const live = new Set();
    for (const b of this.state.boxes) {
      live.add(b.id);
      let r = a.boxes.get(b.id);
      if (!r) { r = { x: b.x, y: b.y, drop: 0 }; a.boxes.set(b.id, r); }
      r.x += (b.x - r.x) * k;
      r.y += (b.y - r.y) * k;
      if (r.drop > 0) r.drop = Math.max(0, r.drop - dt * 3.2);
    }
    for (const id of a.boxes.keys()) if (!live.has(id)) a.boxes.delete(id);
    a.ghosts = a.ghosts.filter((g) => (g.t += dt * 3.2) < 1);
    a.dust = a.dust.filter((p) => ((p.x += p.vx * dt), (p.y += p.vy * dt), (p.life -= dt * 2.2)) > 0);
    a.bubbles = a.bubbles.filter((b) => (b.life -= dt * 0.9) > 0);
    a.vanBump = Math.max(0, a.vanBump - dt * 4);
    a.pickPulse = Math.max(0, (a.pickPulse || 0) - dt * 3);
    a.intro = Math.max(0, a.intro - dt * 2);
    this.time = t / 1000;
    this.draw();
  }

  // ---------- drawing ----------
  draw() {
    const ctx = this.ctx;
    const s = this.tile;
    const b = this.bounds;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, b.w * s, b.h * s);
    ctx.translate(-b.x * s, -b.y * s);

    this.drawPavement(ctx, s);
    const L = this.level;
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        const c = L.tiles[y][x];
        if (c === '#') this.drawWall(ctx, s, x, y);
        else if (c !== ' ' && c !== 'V') this.drawFloor(ctx, s, x, y);
      }
    if (this.van) this.drawVan(ctx, s);
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        const c = L.tiles[y][x];
        if (c === 'T') this.drawTable(ctx, s, x, y);
        if (c === 'P') this.drawPlant(ctx, s, x, y);
        if (c === 'C') this.drawCabinet(ctx, s, x, y);
      }
    for (const g of this.anim.ghosts) {
      const e = g.t * g.t;
      const x = g.from.x + (g.to.x - g.from.x) * e;
      const y = g.from.y + (g.to.y - g.from.y) * e;
      ctx.globalAlpha = 1 - g.t;
      this.drawItem(ctx, s, g.box, x, y, 1 - 0.45 * g.t);
      ctx.globalAlpha = 1;
    }
    for (const box of this.state.boxes) {
      const r = this.anim.boxes.get(box.id);
      if (!r) continue;
      const drop = Math.min(1, r.drop);
      ctx.globalAlpha = 1 - drop;
      this.drawItem(ctx, s, box, r.x, r.y - drop * 0.8, 1 + drop * 0.25);
      ctx.globalAlpha = 1;
    }
    this.state.men.forEach((m, i) => this.drawMan(ctx, s, i));
    for (const p of this.anim.dust) {
      ctx.fillStyle = `rgba(246,240,225,${Math.max(0, p.life) * 0.8})`;
      ctx.beginPath();
      ctx.arc(p.x * s, p.y * s, s * 0.07 * (1.6 - p.life), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const bb of this.anim.bubbles) this.drawBubble(ctx, s, bb);
  }

  drawPavement(ctx, s) {
    const b = this.bounds;
    ctx.fillStyle = C.pavement;
    ctx.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
    ctx.fillStyle = C.pavementDot;
    for (let y = Math.floor(b.y); y < b.y + b.h; y++)
      for (let x = Math.floor(b.x); x < b.x + b.w; x++) {
        ctx.fillRect(x * s, y * s, s, 1);
        ctx.fillRect(x * s, y * s, 1, s);
      }
  }

  drawWall(ctx, s, x, y) {
    ctx.fillStyle = C.wall;
    ctx.fillRect(x * s, y * s, s + 0.5, s + 0.5);
    if (Engine.isFloor(this.level, x, y + 1) || 'TPC'.includes(Engine.tileAt(this.level, x, y + 1))) {
      ctx.fillStyle = C.wallEdge;
      ctx.fillRect(x * s, (y + 1) * s - s * 0.16, s + 0.5, s * 0.16);
    }
  }

  drawFloor(ctx, s, x, y) {
    ctx.fillStyle = C.floor;
    ctx.fillRect(x * s, y * s, s + 0.5, s + 0.5);
    ctx.fillStyle = C.floorLine;
    for (let i = 1; i < 3; i++) ctx.fillRect(x * s, y * s + (s * i) / 3, s, Math.max(1, s * 0.02));
    ctx.fillStyle = C.floorSeam;
    for (let i = 0; i < 3; i++) {
      const off = ((x * 3 + y * 7 + i * 5) % 4) / 4;
      ctx.fillRect(x * s + s * off, y * s + (s * i) / 3, Math.max(1, s * 0.02), s / 3);
    }
  }

  drawVan(ctx, s) {
    const v = this.van;
    const body = this.vanBody();
    const bump = Math.sin(this.anim.vanBump * Math.PI) * 0.04;
    ctx.save();
    const horizontal = v.open === 'left' || v.open === 'right';
    if (horizontal) ctx.translate(0, bump * s); else ctx.translate(bump * s, 0);
    // wheels
    ctx.fillStyle = C.ink;
    const wheels = horizontal
      ? [body.x + body.w * 0.2, body.x + body.w * 0.72].flatMap((wx) => [[wx, body.y - 0.08, 0.42, 0.16], [wx, body.y + body.h - 0.08, 0.42, 0.16]])
      : [body.y + body.h * 0.2, body.y + body.h * 0.72].flatMap((wy) => [[body.x - 0.08, wy, 0.16, 0.42], [body.x + body.w - 0.08, wy, 0.16, 0.42]]);
    wheels.forEach(([x, y, w, h]) => { rrect(ctx, x * s, y * s, w * s, h * s, s * 0.05); ctx.fill(); });
    // shadow + body
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    rrect(ctx, (body.x + 0.08) * s, (body.y + 0.1) * s, body.w * s, body.h * s, s * 0.22);
    ctx.fill();
    ctx.fillStyle = C.vanBody;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(2, s * 0.05);
    rrect(ctx, body.x * s, body.y * s, body.w * s, body.h * s, s * 0.22);
    ctx.fill();
    ctx.stroke();
    // cab: windscreen band + roof stripe
    const cab = { left: 'right', right: 'left', up: 'down', down: 'up' }[v.open];
    ctx.fillStyle = C.glass;
    if (cab === 'right') { rrect(ctx, (v.x1 + 0.28) * s, (body.y + 0.16) * s, 0.26 * s, (body.h - 0.32) * s, s * 0.06); }
    if (cab === 'left') { rrect(ctx, (v.x0 - 0.54) * s, (body.y + 0.16) * s, 0.26 * s, (body.h - 0.32) * s, s * 0.06); }
    if (cab === 'down') { rrect(ctx, (body.x + 0.16) * s, (v.y1 + 0.28) * s, (body.w - 0.32) * s, 0.26 * s, s * 0.06); }
    if (cab === 'up') { rrect(ctx, (body.x + 0.16) * s, (v.y0 - 0.54) * s, (body.w - 0.32) * s, 0.26 * s, s * 0.06); }
    ctx.fill();
    // cargo bed (open roof so you can see boxes land)
    ctx.fillStyle = C.cargo;
    const inset = 0.06;
    rrect(ctx, (v.x0 + inset) * s, (v.y0 + inset) * s, (v.x1 - v.x0 - 2 * inset) * s, (v.y1 - v.y0 - 2 * inset) * s, s * 0.08);
    ctx.fill();
    ctx.fillStyle = C.cargoRib;
    const ribs = 5;
    for (let i = 1; i < ribs; i++) {
      if (horizontal) ctx.fillRect((v.x0 + ((v.x1 - v.x0) * i) / ribs) * s, (v.y0 + inset) * s, Math.max(1, s * 0.04), (v.y1 - v.y0 - 2 * inset) * s);
      else ctx.fillRect((v.x0 + inset) * s, (v.y0 + ((v.y1 - v.y0) * i) / ribs) * s, (v.x1 - v.x0 - 2 * inset) * s, Math.max(1, s * 0.04));
    }
    // stencil lettering on the cab roof
    ctx.fillStyle = C.orange;
    ctx.save();
    const cx = cab === 'right' ? v.x1 + 0.08 : cab === 'left' ? v.x0 - 0.08 : (v.x0 + v.x1) / 2;
    const cy = cab === 'down' ? v.y1 + 0.08 : cab === 'up' ? v.y0 - 0.08 : (v.y0 + v.y1) / 2;
    ctx.translate(cx * s, cy * s);
    if (horizontal) ctx.rotate(cab === 'right' ? Math.PI / 2 : -Math.PI / 2);
    ctx.font = `800 ${Math.round(s * 0.2)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MOVERS', 0, 0);
    ctx.restore();
    // doors swung open against the wall
    ctx.fillStyle = C.vanShade;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    const doorLen = horizontal ? (v.y1 - v.y0) / 2 + 0.14 : (v.x1 - v.x0) / 2 + 0.14;
    const doors = [];
    if (v.open === 'right') doors.push([v.x1, body.y - doorLen, 0.12, doorLen], [v.x1, body.y + body.h, 0.12, doorLen]);
    if (v.open === 'left') doors.push([v.x0 - 0.12, body.y - doorLen, 0.12, doorLen], [v.x0 - 0.12, body.y + body.h, 0.12, doorLen]);
    if (v.open === 'down') doors.push([body.x - doorLen, v.y1, doorLen, 0.12], [body.x + body.w, v.y1, doorLen, 0.12]);
    if (v.open === 'up') doors.push([body.x - doorLen, v.y0 - 0.12, doorLen, 0.12], [body.x + body.w, v.y0 - 0.12, doorLen, 0.12]);
    for (const [x, y, w, h] of doors) {
      ctx.fillRect(x * s, y * s, w * s, h * s);
      ctx.strokeRect(x * s, y * s, w * s, h * s);
    }
    ctx.restore();
  }

  drawTable(ctx, s, x, y) {
    const p = s * 0.1;
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    rrect(ctx, x * s + p + s * 0.05, y * s + p + s * 0.07, s - 2 * p, s - 2 * p, s * 0.12);
    ctx.fill();
    ctx.fillStyle = C.wood;
    rrect(ctx, x * s + p, y * s + p, s - 2 * p, s - 2 * p, s * 0.12);
    ctx.fill();
    ctx.fillStyle = C.woodTop;
    rrect(ctx, x * s + p * 1.6, y * s + p * 1.6, s - 3.2 * p, s - 3.2 * p, s * 0.08);
    ctx.fill();
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    ctx.arc(x * s + s * 0.66, y * s + s * 0.36, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.stroke();
  }

  drawPlant(ctx, s, x, y) {
    const cx = (x + 0.5) * s;
    const cy = (y + 0.5) * s;
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath();
    ctx.arc(cx + s * 0.05, cy + s * 0.07, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.pot;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      ctx.fillStyle = i % 2 ? C.leaf : C.leafLight;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * s * 0.17, cy + Math.sin(a) * s * 0.17, s * 0.2, s * 0.08, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCabinet(ctx, s, x, y) {
    const p = s * 0.06;
    ctx.fillStyle = C.wood;
    ctx.fillRect(x * s + p, y * s + p, s - 2 * p, s - 2 * p);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.strokeRect(x * s + p, y * s + p, s - 2 * p, s - 2 * p);
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x * s + p, y * s + (s * i) / 3);
      ctx.lineTo(x * s + s - p, y * s + (s * i) / 3);
      ctx.stroke();
    }
  }

  drawItem(ctx, s, box, x, y, scale) {
    if (box.heavy) this.drawPiano(ctx, s, x, y, scale);
    else this.drawBox(ctx, s, x, y, scale);
  }

  drawBox(ctx, s, x, y, scale = 1) {
    const size = s * 0.8 * scale;
    const cx = (x + 0.5) * s;
    const cy = (y + 0.5) * s;
    const x0 = cx - size / 2;
    const y0 = cy - size / 2;
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(x0 + s * 0.05, y0 + s * 0.07, size, size);
    ctx.fillStyle = C.kraftLight;
    ctx.fillRect(x0, y0, size, size);
    ctx.fillStyle = C.kraft;
    ctx.fillRect(x0, y0 + size * 0.5, size, size * 0.5);
    ctx.fillStyle = C.tape;
    ctx.fillRect(cx - size * 0.1, y0, size * 0.2, size);
    ctx.strokeStyle = C.kraftDark;
    ctx.lineWidth = Math.max(1, s * 0.025);
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, size - 1, size - 1);
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 + size * 0.4, cy);
    ctx.moveTo(x0 + size * 0.6, cy);
    ctx.lineTo(x0 + size, cy);
    ctx.stroke();
    // "this way up" arrows
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(1, s * 0.03);
    for (const ax of [x0 + size * 0.16, x0 + size * 0.28]) {
      const ay = y0 + size * 0.72;
      ctx.beginPath();
      ctx.moveTo(ax, ay + size * 0.12);
      ctx.lineTo(ax, ay - size * 0.06);
      ctx.moveTo(ax - size * 0.05, ay - size * 0.01);
      ctx.lineTo(ax, ay - size * 0.07);
      ctx.lineTo(ax + size * 0.05, ay - size * 0.01);
      ctx.stroke();
    }
  }

  drawPiano(ctx, s, x, y, scale = 1) {
    const size = s * 0.9 * scale;
    const cx = (x + 0.5) * s;
    const cy = (y + 0.5) * s;
    const x0 = cx - size / 2;
    const y0 = cy - size / 2;
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    rrect(ctx, x0 + s * 0.05, y0 + s * 0.08, size, size, s * 0.08);
    ctx.fill();
    ctx.fillStyle = C.piano;
    rrect(ctx, x0, y0, size, size, s * 0.08);
    ctx.fill();
    ctx.fillStyle = C.pianoSheen;
    rrect(ctx, x0 + size * 0.1, y0 + size * 0.08, size * 0.8, size * 0.5, s * 0.05);
    ctx.fill();
    ctx.fillStyle = C.paper;
    ctx.fillRect(x0 + size * 0.06, y0 + size * 0.68, size * 0.88, size * 0.22);
    ctx.fillStyle = C.piano;
    for (let i = 1; i < 9; i++) {
      if (i % 4 === 3) continue;
      ctx.fillRect(x0 + size * 0.06 + (size * 0.88 * i) / 9 - size * 0.02, y0 + size * 0.68, size * 0.04, size * 0.13);
    }
    // two-person badge
    ctx.fillStyle = C.orange;
    ctx.beginPath();
    ctx.arc(x0 + size * 0.33, y0 + size * 0.33, size * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.teal;
    ctx.beginPath();
    ctx.arc(x0 + size * 0.5, y0 + size * 0.33, size * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.paper;
    ctx.font = `800 ${Math.round(size * 0.16)}px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('×2', x0 + size * 0.6, y0 + size * 0.34);
  }

  drawMan(ctx, s, i) {
    const a = this.anim;
    const pos = a.men[i];
    const nudge = a.nudge[i];
    const active = this.state.active === i;
    const cx = (pos.x + 0.5 + nudge.x) * s;
    const cy = (pos.y + 0.5 + nudge.y) * s;
    const moving = Math.hypot(this.state.men[i].x - pos.x, this.state.men[i].y - pos.y) > 0.02;
    const stride = moving ? Math.sin(this.time * 28) : 0;
    const angle = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[this.facing[i]];
    const m = MOVERS[i];

    if (active) {
      const pulse = a.pickPulse || 0;
      ctx.save();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = Math.max(2, s * 0.05);
      ctx.setLineDash([s * 0.12, s * 0.08]);
      ctx.lineDashOffset = -this.time * s * 0.6;
      ctx.beginPath();
      ctx.arc(cx, cy, s * (0.46 + pulse * 0.15), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(cx + s * 0.04, cy + s * 0.07, s * 0.32, s * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    // arms reach forward, swinging with the stride
    ctx.fillStyle = m.skin;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * (0.2 + side * stride * 0.05), side * s * 0.26, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // shoulders / overalls
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.2, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // head + cap with brim showing which way he faces
    ctx.fillStyle = m.skin;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.arc(-s * 0.02, 0, s * 0.13, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = C.ink;
    rrect(ctx, s * 0.06, -s * 0.11, s * 0.1, s * 0.22, s * 0.04);
    ctx.fill();
    ctx.restore();

    // number tag (always upright)
    const tag = s * 0.17;
    const ty = cy - s * 0.5;
    ctx.fillStyle = active ? C.ink : C.paper;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(1.5, s * 0.03);
    ctx.beginPath();
    ctx.arc(cx + s * 0.3, ty + tag * 0.6, tag, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = active ? C.paper : C.ink;
    ctx.font = `800 ${Math.round(tag * 1.3)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), cx + s * 0.3, ty + tag * 0.66);
  }

  drawBubble(ctx, s, b) {
    const alpha = Math.min(1, b.life * 3);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${Math.round(s * 0.26)}px ${FONT}`;
    const w = ctx.measureText(b.text).width + s * 0.3;
    const h = s * 0.42;
    const x = b.x * s - w / 2;
    const y = (b.y - 0.2 - (1 - b.life) * 0.3) * s - h;
    ctx.fillStyle = C.paper;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = Math.max(2, s * 0.04);
    rrect(ctx, x, y, w, h, s * 0.08);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, b.x * s, y + h / 2 + 1);
    ctx.restore();
  }
}

if (!customElements.get('box-movers')) customElements.define('box-movers', BoxMovers);

window.BoxMovers = { Engine, LEVELS };
})();
