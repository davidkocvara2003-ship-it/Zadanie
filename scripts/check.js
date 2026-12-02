/* =========================================================
   check.js – statická kontrola projektu (make check)
     1. syntax všetkých JS súborov (node --check)
     2. povinné súbory webu existujú
     3. lokálne odkazy v index.html (href/src) vedú na existujúci súbor
     4. web nepoužíva externé knižnice ani CDN (http:// alebo https://)
   Pri akejkoľvek chybe skončí s kódom 1 → zlyhá aj make aj CI.
   ========================================================= */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const REQUIRED = ['index.html', 'style.css', 'greenhouse.js', 'app.js'];

const errors = [];

/** Vráti všetky súbory s danou príponou v priečinku (rekurzívne). */
function listFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full, ext);
    return entry.name.endsWith(ext) ? [full] : [];
  });
}

const rel = (file) => path.relative(ROOT, file);

// 1. Syntax JavaScriptu
const jsFiles = ['data', 'scripts', 'tests'].flatMap((dir) => listFiles(path.join(ROOT, dir), '.js'));
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    errors.push(`Syntaktická chyba v ${rel(file)}:\n${result.stderr.trim()}`);
  }
}
console.log(`JS syntax: skontrolovaných ${jsFiles.length} súborov`);

// 2. Povinné súbory
for (const name of REQUIRED) {
  if (!fs.existsSync(path.join(DATA, name))) {
    errors.push(`Chýba povinný súbor data/${name}`);
  }
}

// 3. Lokálne odkazy v HTML
const htmlFiles = listFiles(DATA, '.html');
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  for (const [, url] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:)?\/\//.test(url) || url.startsWith('#') || url.startsWith('data:')) continue;
    const target = path.join(path.dirname(file), url.split(/[?#]/)[0]);
    if (!fs.existsSync(target)) {
      errors.push(`${rel(file)}: odkaz "${url}" vedie na neexistujúci súbor`);
    }
  }
  if (!/<!DOCTYPE html>/i.test(html)) errors.push(`${rel(file)}: chýba <!DOCTYPE html>`);
  if (!/<meta name="viewport"/i.test(html)) errors.push(`${rel(file)}: chýba meta viewport (responzivita)`);
}
console.log(`HTML odkazy: skontrolovaných ${htmlFiles.length} súborov`);

// 4. Žiadne externé zdroje (CDN) – ESP8266 nemusí mať internet
const webFiles = [...htmlFiles, ...listFiles(DATA, '.css'), ...listFiles(DATA, '.js')];
for (const file of webFiles) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/https?:\/\//.test(line)) {
      errors.push(`${rel(file)}:${i + 1}: externý odkaz nie je povolený → ${line.trim()}`);
    }
  });
}
console.log(`Externé zdroje: skontrolovaných ${webFiles.length} súborov`);

// Výsledok
if (errors.length > 0) {
  console.error(`\nKONTROLA ZLYHALA (${errors.length}):`);
  errors.forEach((e) => console.error(' ✗ ' + e));
  process.exit(1);
}
console.log('\n✓ Kontrola prebehla bez chýb.');
