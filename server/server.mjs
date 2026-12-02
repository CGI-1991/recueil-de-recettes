import { createServer } from 'node:http';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createStore } from './store.mjs';
import { importPlan } from './validation.mjs';
import { getContext } from '../shared/recipes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HASH = value => createHash('sha256').update(value).digest('hex');
const MAX_BODY = 20 * 1024 * 1024;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const loops = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const safeEqual = (a, b) => typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const httpError = (status, message, details) => Object.assign(new Error(message), { status, details });
const cookies = request => Object.fromEntries((request.headers.cookie ?? '').split(';').map(part => { const i = part.indexOf('='); return i > 0 ? [part.slice(0, i).trim(), part.slice(i + 1)] : ['', '']; }).filter(([k]) => k));

export function createApplication(options = {}) {
  const config = {
    publicUrl: process.env.PUBLIC_URL || 'http://localhost:3000',
    clientId: process.env.GITHUB_CLIENT_ID || '', clientSecret: process.env.GITHUB_CLIENT_SECRET || '',
    ownerId: process.env.OWNER_GITHUB_ID || '219807781', ownerLogin: process.env.OWNER_GITHUB_LOGIN || 'CGI-1991',
    production: process.env.NODE_ENV === 'production', devAuth: process.env.DEV_AUTH === '1',
    databasePath: process.env.DATABASE_PATH || resolve(root, 'data/recueil.sqlite'), recipesPath: resolve(root, 'recipes'),
    fetcher: fetch, seed: true, ...options,
  };
  const publicOrigin = new URL(config.publicUrl).origin;
  const secure = publicOrigin.startsWith('https:');
  if (config.production && !secure) throw new Error('PUBLIC_URL doit utiliser HTTPS en production.');
  const authConfigured = !!(config.clientId && config.clientSecret && config.ownerId);
  const store = createStore(config.databasePath);
  if (config.seed) store.seed(config.recipesPath);
  const sessionCookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

  function identity(request) {
    if (config.devAuth && !config.production && loops.has(request.socket.remoteAddress)) return { id: config.ownerId, login: config.ownerLogin, name: 'Mode local' };
    const token = cookies(request).recueil_session;
    if (!token || !/^[\w-]{43}$/.test(token)) return null;
    const row = store.db.prepare('SELECT user_json,expires_at FROM sessions WHERE token_hash=?').get(HASH(token));
    return row && row.expires_at > Date.now() ? JSON.parse(row.user_json) : null;
  }

  async function body(request) {
    if (!request.headers['content-type']?.startsWith('application/json')) throw httpError(415, 'Un fichier JSON est attendu.');
    if (Number(request.headers['content-length'] || 0) > MAX_BODY) throw httpError(413, 'Ce fichier dépasse 20 Mo.');
    const chunks = []; let length = 0;
    for await (const chunk of request) { length += chunk.length; if (length > MAX_BODY) throw httpError(413, 'Ce fichier dépasse 20 Mo.'); chunks.push(chunk); }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw httpError(400, 'Le fichier JSON est illisible.'); }
  }

  function send(request, response, status, value, headers = {}) {
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(typeof value === 'string' ? value : JSON.stringify(value));
    const compressed = bytes.length > 1024 && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
    response.writeHead(status, { 'Content-Type': Buffer.isBuffer(value) || typeof value === 'string' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Vary': 'Accept-Encoding', ...(compressed ? { 'Content-Encoding': 'gzip' } : {}), ...headers });
    response.end(compressed ? gzipSync(bytes) : bytes);
  }
  const redirect = (response, target, headers = {}) => { response.writeHead(302, { Location: target, 'Cache-Control': 'no-store', ...headers }); response.end(); };

  async function handle(request, response) {
    response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    const url = new URL(request.url, publicOrigin), path = url.pathname;
    if (request.method === 'GET' && path === '/api/health') return send(request, response, 200, { ok: true });
    if (request.method === 'GET' && path === '/api/session') {
      const user = identity(request);
      return send(request, response, 200, { authenticated: !!user, user, authConfigured, localMode: !!(config.devAuth && !config.production && loops.has(request.socket.remoteAddress)) });
    }
    if (request.method === 'GET' && path === '/auth/github') {
      if (!authConfigured) throw httpError(503, 'La connexion GitHub doit être configurée sur cet hébergement.');
      const state = randomBytes(24).toString('base64url'), verifier = randomBytes(32).toString('base64url');
      store.db.prepare('DELETE FROM oauth_states WHERE expires_at<?').run(Date.now());
      store.db.prepare('INSERT INTO oauth_states(state_hash,verifier,expires_at) VALUES (?,?,?)').run(HASH(state), verifier, Date.now() + 600_000);
      const authorization = new URL('https://github.com/login/oauth/authorize');
      authorization.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: `${publicOrigin}/auth/callback`, login: config.ownerLogin, scope: '', state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', allow_signup: 'false' }).toString();
      return redirect(response, authorization.href, { 'Set-Cookie': sessionCookie('recueil_oauth_state', state, 600) });
    }
    if (request.method === 'GET' && path === '/auth/callback') {
      const state = url.searchParams.get('state'), code = url.searchParams.get('code');
      const savedCookie = cookies(request).recueil_oauth_state;
      if (!state || !safeEqual(savedCookie, state) || !code) throw httpError(400, 'La connexion a expiré. Reviens à l’accueil et reconnecte-toi.');
      const row = store.db.prepare('SELECT verifier,expires_at FROM oauth_states WHERE state_hash=?').get(HASH(state));
      store.db.prepare('DELETE FROM oauth_states WHERE state_hash=?').run(HASH(state));
      if (!row || row.expires_at < Date.now()) throw httpError(400, 'La connexion a expiré.');
      const tokenResponse = await config.fetcher('https://github.com/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, code, redirect_uri: `${publicOrigin}/auth/callback`, code_verifier: row.verifier }), signal: AbortSignal.timeout(15_000) });
      if (!tokenResponse.ok) throw httpError(502, 'GitHub n’a pas pu terminer la connexion.');
      const token = await tokenResponse.json();
      if (!token.access_token) throw httpError(401, 'GitHub a refusé la connexion.');
      const profileResponse = await config.fetcher('https://api.github.com/user', { headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token.access_token}`, 'User-Agent': 'Recueil-de-recettes', 'X-GitHub-Api-Version': '2022-11-28' }, signal: AbortSignal.timeout(15_000) });
      if (!profileResponse.ok) throw httpError(502, 'Impossible de vérifier ton compte GitHub.');
      const profile = await profileResponse.json();
      if (String(profile.id) !== String(config.ownerId)) throw httpError(403, 'Ce recueil est privé. Ce compte GitHub n’y a pas accès.');
      const session = randomBytes(32).toString('base64url'), user = { id: String(profile.id), login: profile.login, name: profile.name || profile.login };
      store.db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());
      store.db.prepare('INSERT INTO sessions(token_hash,user_json,expires_at) VALUES (?,?,?)').run(HASH(session), JSON.stringify(user), Date.now() + 7 * 86400_000);
      // The GitHub access token is deliberately not retained: the app only needs identity.
      return redirect(response, '/', { 'Set-Cookie': [sessionCookie('recueil_session', session, 7 * 86400), sessionCookie('recueil_oauth_state', '', 0)] });
    }

    if (path.startsWith('/api/')) {
      const user = identity(request);
      if (!user) throw httpError(401, 'Connecte-toi pour ouvrir ton recueil.');
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
        const localPreview = config.devAuth && !config.production && loops.has(request.socket.remoteAddress);
        if (request.headers['x-recueil-request'] !== '1' || (!localPreview && request.headers.origin && request.headers.origin !== publicOrigin)) throw httpError(403, 'Requête non autorisée. Recharge cette page.');
      }
      if (path === '/api/bootstrap' && request.method === 'GET') return send(request, response, 200, { catalogue: store.catalogue(), catalogue_revision: store.revision(), pantry: store.pantry(), favorites: store.favorites(), progress: store.progress(), user });
      if (path === '/api/logout' && request.method === 'POST') {
        const session = cookies(request).recueil_session;
        if (session) store.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(HASH(session));
        return send(request, response, 200, { ok: true }, { 'Set-Cookie': sessionCookie('recueil_session', '', 0) });
      }
      if (path === '/api/import/preview' && request.method === 'POST') {
        const payload = await body(request), plan = importPlan(store.catalogue(), payload.bundle ?? payload);
        return send(request, response, 200, { ...plan, catalogue_revision: store.revision() });
      }
      if (path === '/api/import' && request.method === 'POST') {
        const payload = await body(request);
        if (!Number.isInteger(payload.catalogue_revision)) throw httpError(400, 'Vérifie le fichier avant de l’importer.');
        return send(request, response, 200, store.applyBundle(payload.bundle, payload.catalogue_revision));
      }
      if (path.startsWith('/api/pantry/') && request.method === 'PUT') {
        const id = decodeURIComponent(path.slice('/api/pantry/'.length));
        if (!store.db.prepare('SELECT id FROM ingredients WHERE id=?').get(id)) throw httpError(404, 'Ingrédient inconnu.');
        const p = await body(request);
        if (p.status === null) store.db.prepare('DELETE FROM pantry WHERE ingredient_id=?').run(id);
        else {
          if (!['present', 'absent'].includes(p.status)) throw httpError(400, 'Choisis présent ou absent.');
          const quantity = p.status === 'present' ? (p.quantity ?? null) : null;
          if (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0 || !['g', 'ml', 'piece', 'pinch'].includes(p.unit))) throw httpError(400, 'La quantité doit être positive, avec son unité.');
          store.db.prepare('INSERT INTO pantry(ingredient_id,status,quantity,unit,approximate,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(ingredient_id) DO UPDATE SET status=excluded.status,quantity=excluded.quantity,unit=excluded.unit,approximate=excluded.approximate,updated_at=excluded.updated_at').run(id, p.status, quantity, quantity === null ? null : p.unit, p.approximate === false ? 0 : 1, new Date().toISOString());
        }
        return send(request, response, 200, { pantry: store.pantry() });
      }
      if (path.startsWith('/api/favorites/') && request.method === 'PUT') {
        const id = decodeURIComponent(path.slice('/api/favorites/'.length));
        if (!store.db.prepare('SELECT id FROM recipes WHERE id=?').get(id)) throw httpError(404, 'Recette inconnue.');
        const p = await body(request);
        if (typeof p.favorite !== 'boolean') throw httpError(400, 'Choix de favori invalide.');
        if (p.favorite) store.db.prepare('INSERT OR IGNORE INTO favorites(recipe_id) VALUES (?)').run(id);
        else store.db.prepare('DELETE FROM favorites WHERE recipe_id=?').run(id);
        return send(request, response, 200, { favorites: store.favorites() });
      }
      if (path === '/api/progress' && request.method === 'PUT') {
        const p = await body(request), recipeRow = store.db.prepare('SELECT content FROM recipes WHERE id=?').get(p.recipe_id);
        if (!recipeRow) throw httpError(404, 'Recette inconnue.');
        const recipe = JSON.parse(recipeRow.content), { variant, method } = getContext(recipe, p.variant, p.method);
        const ready = p.checked_ingredients ?? [];
        if (variant.id !== p.variant || method.id !== p.method || !Number.isInteger(p.step) || p.step < 0 || p.step >= method.steps.length || !Array.isArray(p.done) || p.done.some(id => !method.steps.some(s => s.id === id)) || !recipe.servings.choices.includes(p.servings) || !Array.isArray(ready) || ready.some(id => !method.ingredients.some(a => a.ingredient_id === id))) throw httpError(400, 'Progression invalide.');
        const content = { step: p.step, done: [...new Set(p.done)], servings: p.servings, checked_ingredients: [...new Set(ready)] }, context = `${recipe.id}/${variant.id}/${method.id}`;
        store.db.prepare('INSERT INTO progress(context_id,recipe_id,content,updated_at) VALUES (?,?,?,?) ON CONFLICT(context_id) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at').run(context, recipe.id, JSON.stringify(content), new Date().toISOString());
        return send(request, response, 200, { ok: true });
      }
      if (path === '/api/export/catalogue' && request.method === 'GET') return send(request, response, 200, store.catalogue(), { 'Content-Disposition': 'attachment; filename="recueil-de-recettes.json"' });
      if (path === '/api/export/pantry' && request.method === 'GET') return send(request, response, 200, { schema_version: 1, exported_at: new Date().toISOString(), items: store.pantry() }, { 'Content-Disposition': 'attachment; filename="ma-reserve.json"' });
      throw httpError(404, 'Cette action est introuvable.');
    }

    if (!['GET', 'HEAD'].includes(request.method)) throw httpError(405, 'Méthode non autorisée.');
    let filename;
    if (path.startsWith('/shared/')) filename = resolve(root, `.${decodeURIComponent(path)}`);
    else filename = resolve(root, 'public', path === '/' ? 'index.html' : `.${decodeURIComponent(path)}`);
    const safeRoots = [resolve(root, 'public') + sep, resolve(root, 'shared') + sep];
    if (!safeRoots.some(p => filename.startsWith(p))) throw httpError(404, 'Page introuvable.');
    let bytes;
    try { const info = await stat(filename); if (!info.isFile()) throw new Error(); bytes = await readFile(filename); } catch { throw httpError(404, 'Page introuvable.'); }
    return send(request, response, 200, request.method === 'HEAD' ? Buffer.alloc(0) : bytes, { 'Content-Type': MIME[extname(filename)] || 'application/octet-stream' });
  }

  const server = createServer((request, response) => handle(request, response).catch(error => {
    if (response.headersSent) { response.end(); return; }
    const status = error.status || 500;
    if (status === 500) console.error('Erreur serveur :', error.message);
    send(request, response, status, { error: status === 500 ? 'L’action n’a pas pu être terminée. Réessaie dans un instant.' : error.message, ...(error.details ? { details: error.details } : {}) });
  }));
  server.requestTimeout = 30_000;
  return { server, store, config };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApplication();
  const argument = name => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const port = Number(argument('--port') || process.env.PORT || 3000), host = argument('--host') || process.env.HOST || '127.0.0.1';
  app.server.listen(port, host, () => console.log(`Recueil de recettes prêt sur ${host}:${port}. Connexion GitHub ${app.config.clientId && app.config.clientSecret ? 'configurée' : 'à configurer'}.`));
  const close = () => app.server.close(() => { app.store.close(); process.exit(0); });
  process.on('SIGTERM', close); process.on('SIGINT', close);
}
