// Bundles src/ into one self-contained, embeddable script: dist/box-movers.js
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, 'src', f), 'utf8');
const banner = `/*! Box Movers: a two-mover box pushing puzzle. Drop in with <script src="box-movers.js"></script> and <box-movers></box-movers>. */`;
const out = `${banner}
(function () {
'use strict';
${read('engine.js')}
${read('levels.js')}
if (typeof window === 'undefined' || !window.customElements) return;
${read('component.js')}
window.BoxMovers = { Engine, LEVELS };
})();
`;
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'box-movers.js'), out);
console.log(`dist/box-movers.js  ${(out.length / 1024).toFixed(1)} KB`);

// Static site for hosting: the demo page plus the script at a stable embed URL (/box-movers.js).
mkdirSync(join(root, 'site'), { recursive: true });
writeFileSync(join(root, 'site', 'box-movers.js'), out);
const page = readFileSync(join(root, 'index.html'), 'utf8').replace('src="dist/box-movers.js"', 'src="box-movers.js"');
writeFileSync(join(root, 'site', 'index.html'), page);
console.log('site/ ready to deploy');
