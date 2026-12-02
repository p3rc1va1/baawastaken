// A tiny static file server for the fixture sites the e2e tests build (node tests/serve-static.mjs <dir> <port>).
// Like Cloudflare's static hosting: /blog serves blog/index.html, and anything missing gets 404.html with status 404.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const [dir, port] = [process.argv[2], Number(process.argv[3])];
const types = { '.html': 'text/html; charset=utf-8', '.xml': 'application/xml', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain' };

const file = (p) => (existsSync(p) && statSync(p).isFile() ? p : null);

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const hit = file(join(dir, path)) ?? file(join(dir, path, 'index.html')) ?? file(join(dir, `${path}.html`));
  const target = hit ?? join(dir, '404.html');
  res.writeHead(hit ? 200 : 404, { 'content-type': types[extname(target)] ?? 'application/octet-stream' });
  res.end(readFileSync(target));
}).listen(port, '127.0.0.1');
