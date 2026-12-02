/* =========================================================
   build.js – zostavenie webu do dist/ (make build)
   Skopíruje súbory z data/ do dist/ a vypíše ich veľkosť.
   Obsah dist/ sa neskôr nahrá do LittleFS na ESP8266
   (PlatformIO: pio run --target uploadfs).
   ========================================================= */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'data');
const DIST = path.join(ROOT, 'dist');

/** Približná veľkosť LittleFS oddielu na ESP8266 s 4 MB flash (1 MB). */
const FS_LIMIT_BYTES = 1024 * 1024;

if (!fs.existsSync(path.join(SRC, 'index.html'))) {
  console.error('Chýba data/index.html – nie je čo zostaviť.');
  process.exit(1);
}

// Čistý build: starý dist/ zmažeme a skopírujeme data/ nanovo
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(SRC, DIST, { recursive: true });

// Informácie o zostavení (užitočné pri ladení na doske)
const files = fs.readdirSync(DIST).filter((name) => fs.statSync(path.join(DIST, name)).isFile());
const info = {
  name: 'greenhouse-dashboard',
  builtAt: new Date().toISOString(),
  files
};
fs.writeFileSync(path.join(DIST, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');

// Prehľad veľkostí
let total = 0;
console.log('Zostavené do dist/:');
for (const name of [...files, 'build-info.json']) {
  const size = fs.statSync(path.join(DIST, name)).size;
  total += size;
  console.log('  ' + name.padEnd(18) + String(size).padStart(7) + ' B');
}
console.log('  ' + 'SPOLU'.padEnd(18) + String(total).padStart(7) + ' B');

if (total > FS_LIMIT_BYTES) {
  console.error(`Build je väčší ako ${FS_LIMIT_BYTES} B – nezmestí sa do LittleFS.`);
  process.exit(1);
}
console.log('✓ Build hotový.');
