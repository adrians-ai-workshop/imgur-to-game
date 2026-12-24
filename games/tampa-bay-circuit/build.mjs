// Builds a standalone index.html that works from file:// (double-click).
// The modular src/ + vendor/ remain the source of truth; run `node build.mjs`
// after editing them. The generated index.html inlines Three.js and all
// modules into one classic <script> (no ES-module imports => no CORS block).
import { readFileSync, writeFileSync, copyFileSync } from 'fs';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(`${dir}/${p}`, 'utf8');

// 1. Three.js: wrap the module build in an IIFE returning its export list.
let three = read('vendor/three.module.js');
const m = three.match(/^export\s*\{([\s\S]*?)\};?\s*$/m);
if (!m) { console.error('three.module.js export block not found'); process.exit(1); }
three = three.replace(/^export\s*\{[\s\S]*?\};?\s*$/m, '');
const threeNS = `const THREE = (() => {\n${three}\nreturn { ${m[1].trim()} };\n})();`;

// 2. Source modules: drop import lines, strip `export ` prefixes.
const strip = (src) => src
  .replace(/import[\s\S]*?from\s+['"][^'"]+['"]\s*;/g, '') // whole statements, incl. multi-line
  .replace(/^export\s+(?=(?:function|const|let|class)\b)/gm, '');

const parts = [
  '/* ===== Three.js r160 (vendored, inlined) ===== */', threeNS,
  '/* ===== src/track.js ===== */', strip(read('src/track.js')),
  '/* ===== src/scenery.js ===== */', strip(read('src/scenery.js')),
  '/* ===== src/audio.js ===== */', strip(read('src/audio.js')),
  '/* ===== src/main.js ===== */', strip(read('src/main.js')),
];
const bundle = parts.join('\n');

// 3. Template -> standalone index.html.
let html = read('index.template.html');
const marker = '<script type="module" src="src/main.js"></script>';
if (!html.includes(marker)) { console.error('template script marker not found'); process.exit(1); }
// Replacer function: bundle contains $' / $& sequences that replace() would expand.
html = html.replace(marker, () => `<script>\n${bundle}\n</script>`);
writeFileSync(`${dir}/index.html`, html);
console.log(`built index.html (${(html.length / 1024).toFixed(0)} KB, standalone / file:// safe)`);
