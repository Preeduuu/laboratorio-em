// Servidor local mínimo para abrir o app no computador: npm start → http://localhost:5173
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const PORTA = Number(process.env.PORT) || 5173;

http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const arq = path.join(RAIZ, url.endsWith('/') ? `${url}index.html` : url);
    if (!arq.startsWith(RAIZ)) throw new Error('fora da pasta');
    const corpo = await readFile(arq);
    res.writeHead(200, { 'content-type': `${TIPOS[path.extname(arq)] || 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' });
    res.end(corpo);
  } catch { res.writeHead(404).end('Não encontrado'); }
}).listen(PORTA, '127.0.0.1', () => console.log(`http://localhost:${PORTA}`));
