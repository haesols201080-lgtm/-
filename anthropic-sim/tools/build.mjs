// Builds the single-file game: node tools/build.mjs
// Inlines src/*.js (in order) into src/00-head.html → index.html
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const order = ['sf-data.js', 'sf-ground.js', 'sf-roof.js', 'sf-naip.js','sf-lanes.js','sf-xwalks.js', '10-engine.js', '15-ground.js', '16-facade.js', '20-city.js', '21-streets.js', '22-buildings.js', '24-people.js', '25-cars.js', '26-trees.js', '27-furniture.js', '30-interiors.js', '32-seoul.js', '40-ui.js', '50-story.js', '52-office.js', '60-main.js'];
let code = '';
for (const f of order) {
  const p = path.join(root, 'src', f);
  if (!fs.existsSync(p)) { console.warn('skip', f); continue; }
  code += `\n// ===== ${f} =====\n` + fs.readFileSync(p, 'utf8');
}
const head = fs.readFileSync(path.join(root, 'src', '00-head.html'), 'utf8');
const out = head.replace('/*__CODE__*/', () => code);
fs.writeFileSync(path.join(root, 'index.html'), out);
console.log('index.html', (out.length / 1024).toFixed(0) + ' KB');
