/* =========================================================
   clean.js – zmaže vygenerované súbory (make clean)
   fs.rmSync funguje rovnako na Windows aj Linuxe (namiesto rm -rf).
   ========================================================= */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const GENERATED = ['dist', 'coverage'];

for (const name of GENERATED) {
  const target = path.join(ROOT, name);
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
    console.log(`Zmazané: ${name}/`);
  }
}
console.log('✓ Vyčistené.');
