// Kleiner Testserver für app/. Nur auf diesem Rechner erreichbar (http://localhost:8080).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const wurzel = fileURLToPath(new URL('../app/', import.meta.url));
const port = Number(process.argv[2] || 8080);
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  try {
    let pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (pfad.endsWith('/')) pfad += 'index.html';
    const datei = normalize(join(wurzel, pfad));
    if (!datei.startsWith(wurzel.endsWith(sep) ? wurzel : wurzel + sep)) throw 0;
    const inhalt = await readFile(datei);
    res.writeHead(200, { 'Content-Type': TYP[extname(datei)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(inhalt);
  } catch {
    res.writeHead(404).end('Nicht gefunden');
  }
}).listen(port, '127.0.0.1', () => console.log(`PBSmart: http://localhost:${port}`));
