import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import './build-static.mjs';

const args = process.argv.slice(2), option = name => args[args.indexOf(name) + 1];
const host = args.includes('--host') ? option('--host') : '127.0.0.1';
const port = Number(args.includes('--port') ? option('--port') : process.env.PORT ?? 3000);
const root = resolve(fileURLToPath(new URL('../dist/', import.meta.url))), prefix = '/recueil-de-recettes/';
const types = { '.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json' };
const server = createServer(async (req,res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') { res.writeHead(302,{Location:prefix});res.end();return; }
    if (!url.pathname.startsWith(prefix) || !['GET','HEAD'].includes(req.method)) { res.writeHead(404);res.end('Introuvable');return; }
    const relative = decodeURIComponent(url.pathname.slice(prefix.length)) || 'index.html';
    const filename = resolve(root, relative);
    if (!filename.startsWith(root + sep) || !(await stat(filename)).isFile()) throw new Error('Not found');
    const bytes = await readFile(filename);
    res.writeHead(200,{'Content-Type':types[extname(filename)]??'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch { res.writeHead(404);res.end('Introuvable'); }
});
server.listen(port,host,()=>console.log(`Recueil statique : http://${host}:${port}${prefix}`));
