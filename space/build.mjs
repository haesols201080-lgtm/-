// Bundles the game into one self-contained index.html (three.js + game code + terrain worker inline).
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const watch = process.argv.includes('--dev');
const minify = !watch;

const worker = await esbuild.build({
  entryPoints: ['src/world/terrain-worker.js'],
  bundle: true, write: false, format: 'iife', minify, target: 'es2020',
});
const workerSrc = worker.outputFiles[0].text;

const main = await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true, write: false, format: 'iife', minify, target: 'es2020',
  define: { __WORKER_SRC__: JSON.stringify(workerSrc) },
  legalComments: 'none',
});
let js = main.outputFiles[0].text;
js = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const tpl = readFileSync('index.template.html', 'utf8');
const i = tpl.indexOf('/*__BUNDLE__*/');
if (i < 0) throw new Error('bundle marker missing');
const html = tpl.slice(0, i) + js + tpl.slice(i + '/*__BUNDLE__*/'.length);
writeFileSync('index.html', html);
console.log(`index.html  ${(html.length / 1024).toFixed(0)} KB  (worker ${(workerSrc.length / 1024).toFixed(0)} KB)`);
