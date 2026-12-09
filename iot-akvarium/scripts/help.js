/* =========================================================
   help.js – vypíše ciele Makefile s ich popisom
   Popis sa berie z komentára "## ..." za názvom cieľa,
   takže nápoveda je vždy v súlade s Makefile.
   ========================================================= */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const makefile = fs.readFileSync(path.join(__dirname, '..', 'Makefile'), 'utf8');
const pattern = /^([a-zA-Z_-]+):.*?##\s*(.+)$/gm;

console.log('Použitie: make <príkaz>\n');
for (const [, target, description] of makefile.matchAll(pattern)) {
  console.log('  ' + target.padEnd(8) + description);
}
console.log('\nPríklad: make run   (iný port: make run PORT=3000)');
