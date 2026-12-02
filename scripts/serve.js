/* =========================================================
   serve.js – jednoduchý lokálny web server (iba Node.js)
   Použitie:  node scripts/serve.js [priečinok] [port]
   Príklad:   node scripts/serve.js data 8080
   ========================================================= */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.argv[2] || 'data');
const port = Number(process.argv[3] || process.env.PORT || 8080);

/** MIME typy súborov, ktoré dashboard používa. */
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

if (!fs.existsSync(root)) {
  console.error(`Priečinok ${root} neexistuje.`);
  process.exit(1);
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Neplatný port: ${process.argv[3]}`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  // Z URL zoberieme iba cestu (bez ?parametrov) a dekódujeme ju
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  if (urlPath.endsWith('/')) urlPath += 'index.html';

  // Ochrana: súbor musí ležať vnútri root (žiadne ../../)
  const filePath = path.join(root, path.normalize(urlPath));
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 – súbor nenájdený');
      console.log(`404 ${urlPath}`);
      return;
    }
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE'
    ? `Port ${port} je obsadený. Skúste: make run PORT=3000`
    : err.message);
  process.exit(1);
});

server.listen(port, () => {
  console.log(`Dashboard beží na http://localhost:${port}  (priečinok ${path.relative(process.cwd(), root) || '.'})`);
  console.log('Ukončenie: Ctrl+C');
});
