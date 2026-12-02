# Box Movers

A small puzzle game about two removal men emptying a flat. Push every box into the van, where it disappears. Pianos are too heavy for one person, so they only move when both movers push in a line, one behind the other.

There are eight jobs. Each one is checked by a solver, so every job can be finished.

## Playing

| Action | Keyboard | Touch |
|---|---|---|
| Move the selected mover | Arrows or WASD | Swipe on the board, tap next to the mover, or use the pad |
| Swap movers | Space (or 1 and 2) | Tap a mover, or the Mover buttons |
| Undo | Z | Undo button |
| Restart the job | R | Restart button |
| Next job after a win | Enter | Next job button |

Progress and best scores are saved in the browser. Par is the fewest possible moves for jobs 1 to 5. Jobs 6 to 8 are too large to search exhaustively, so they show a target instead (the best solution found so far), which can be beaten.

## Embedding

The whole game is one file, `dist/box-movers.js` (about 50 KB, no dependencies). It defines a `<box-movers>` element, which keeps its styles inside its own shadow DOM so it won't clash with the host page.

```html
<script src="box-movers.js"></script>
<box-movers></box-movers>
```

It fills the width of its container (up to 920px) and resizes itself. It can also go in an iframe pointing at `index.html`.

Optional attributes:

- `level="3"` starts on a given job.
- `sound="off"` starts muted.
- `all-unlocked` lets players pick any job straight away.
- `no-save` stops it writing progress to localStorage.
- `dpad` always shows the on-screen pad (it appears on touch screens automatically).

The element fires a `levelcomplete` event, so the host page can react to a finished job:

```js
document.querySelector('box-movers').addEventListener('levelcomplete', (e) => {
  console.log(e.detail); // { level, name, moves, par, stars }
});
```

### Custom levels

Put a JSON array of jobs inside the element to replace the built-in set:

```html
<box-movers>
  <script type="application/json">
    [{ "name": "Garden Shed", "hint": "Mind the plant.", "par": 0,
       "map": ["#######   ",
               "#A.b...VV ",
               "#B..P.#VV ",
               "#######   "] }]
  </script>
</box-movers>
```

Map legend: `#` wall, `.` floor, space for outside, `V` van, `A` and `B` the two movers, `b` box, `H` piano, and `T`, `P`, `C` for a table, plant and cabinet (fixed obstacles). Put the van's `V` cells just outside a gap in the wall, with a couple of spare spaces beyond them for the cab. Set `par` to 0 if you don't know it.

## Developing

- `src/engine.js` holds the rules (pure functions, no DOM).
- `src/levels.js` holds the jobs.
- `src/component.js` handles drawing, input and sound.
- `node tools/build.mjs` bundles these into `dist/box-movers.js`.
- `node tools/solve.mjs` checks every level is solvable and reports its par. It exits with an error if any level can't be finished. `node tools/solve.mjs --try candidates.json` tests draft maps (a JSON object of name to map rows), and adding `--quick` uses the faster, non-exhaustive search for big rooms. The solver cross-checks its fast rules against `engine.js` before searching.

Two design rules fall out of the mechanics. A box against the far wall can never be pushed away from it. And a piano needs two free cells behind it in the direction you want it to go, so a piano in the second row can never be pushed down.

## Deploying

The game is live at https://box-movers.jamesa333uk.workers.dev, and the embeddable script is at https://box-movers.jamesa333uk.workers.dev/box-movers.js. To redeploy, run `node tools/build.mjs` (which writes the static site to `site/`) and then `npx wrangler deploy`, which uploads `site/` to Cloudflare as set in `wrangler.jsonc`.
