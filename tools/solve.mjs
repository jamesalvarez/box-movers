// Proves every level is solvable and prints its par (fewest moves).
// Usage: node tools/solve.mjs [levelNumber]   or   node tools/solve.mjs --try candidates.json
import { readFileSync } from 'node:fs';
import { LEVELS, describe, solveQuick } from './solver-lib.mjs';

let entries = LEVELS.map((def, i) => [i + 1, def]);
if (process.argv[2] === '--try') {
  const cands = JSON.parse(readFileSync(process.argv[3], 'utf8'));
  entries = Object.entries(cands).map(([name, map]) => [name, { name, map }]);
} else if (process.argv[2]) {
  entries = entries.filter(([n]) => n === Number(process.argv[2]));
}

let failed = false;
for (const [n, def] of entries) {
  if (process.argv.includes('--quick') || def.quick) {
    const tries = [2, 3].map((weight) => solveQuick(def, { weight, limit: 6_000_000 })).filter((t) => t.moves !== null);
    const q = tries.sort((x, y) => x.moves - y.moves)[0] || { moves: null, states: 0 };
    if (q.moves === null) failed = true;
    console.log(`${String(n).padStart(2)} ${String(def.name).padEnd(18)} target=${q.moves ?? 'NOT FOUND'} (quick search)${def.par && q.moves && def.par !== q.moves ? `  (levels.js says ${def.par})` : ''}`);
    continue;
  }
  const r = describe(def);
  if (r.moves === null) failed = true;
  const parNote = def.par && r.moves !== null && def.par !== r.moves ? `  (levels.js says ${def.par})` : '';
  console.log(
    `${String(n).padStart(2)} ${String(def.name).padEnd(18)} par=${r.moves ?? 'UNSOLVABLE'}${parNote}` +
      `  needsTeam=${!r.soloA && !r.soloB}  soloA=${r.soloA} soloB=${r.soloB}  ${r.ms}ms${r.aborted ? ' ABORTED' : ''}` +
      ``,
  );
}
process.exit(failed ? 1 : 0);
