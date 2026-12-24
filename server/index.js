import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { db } from './db.js';
import { verifyToken, clientIp, allow } from './auth.js';
import { attach, broadcast } from './game/hub.js';
import { queue } from './game/lobby.js';
import { live } from './game/match.js';
import { dailyRanks } from './rankings.js';
import { handleApi } from './http/api.js';
import './http/admin.js';
import './http/pay.js';
import { loadTemplate, renderPage, sitemap, robots } from './http/pages.js';
import { ogImage } from './http/og.js';
import { avatarImage } from './http/avatar.js';
import { validLook } from '../shared/wardrobe.js';
import { SECURITY, reply, json, squeeze } from './http/kit.js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };

// The built site is small, so it is compressed once at start-up and served from memory.
const files = new Map();
async function loadFiles() {
  for (const f of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || f.name.endsWith('.html')) continue;
    const full = join(f.parentPath, f.name), body = await readFile(full), ext = extname(f.name);
    const text = !['.woff2', '.png', '.webp', '.jpg', '.ico', '.mp3'].includes(ext);
    files.set('/' + relative(dist, full).split(sep).join('/'), {
      type: TYPES[ext] ?? 'application/octet-stream', body,
      br: text ? await squeeze(body, 'br', true) : null, gzip: text ? await squeeze(body, 'gzip') : null,
    });
  }
}

function serveFile(req, res, path, file) {
  const accept = req.headers['accept-encoding'] ?? '';
  const v = (/\bbr\b/.test(accept) && file.br) || (/\bgzip\b/.test(accept) && file.gzip) || { body: file.body };
  res.writeHead(200, { 'content-type': file.type, 'content-length': v.body.length, vary: 'accept-encoding', 'cache-control': /^\/(assets|fonts)\//.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400', ...(v.encoding && { 'content-encoding': v.encoding }) });
  res.end(req.method === 'HEAD' ? undefined : v.body);
}

async function handle(req, res) {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://x');
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') || '/' : '/';
  const ip = clientIp(req);

  if (path === '/healthz') { await db.query('select 1'); return json(req, res, 200, { ok: true }); }

  if (path.startsWith('/api/')) {
    const origin = req.headers.origin;
    if (origin && config.origins.has(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('access-control-allow-headers', 'authorization, content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    }
    if (!allow(`api:${ip}`, 600, 60)) return json(req, res, 429, { error: 'Too many requests. Wait a minute.' });
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    const user = bearer ? await verifyToken(bearer) : null;
    return handleApi({ req, res, path, q: url.searchParams, ip, user });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  const file = files.get(path);
  if (file) return serveFile(req, res, path, file);
  if (path === '/robots.txt') return reply(req, res, 200, robots(), { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' });
  if (path === '/sitemap.xml') return reply(req, res, 200, await sitemap(), { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' });
  const look = /^\/avatar\/([0-9a-z]{12})(-face)?\.webp$/.exec(path);
  if (look) {
    if (!validLook(look[1])) { res.writeHead(404); return res.end(); }
    if (!allow(`avatar:${ip}`, 1500, 60)) { res.writeHead(429); return res.end(); }
    return reply(req, res, 200, await avatarImage(look[1], look[2] ? 'face' : 'full'), { 'content-type': 'image/webp', 'cache-control': 'public, max-age=2592000' });
  }
  const og = /^\/og\/(\w+)\.png$/.exec(path);
  if (og) {
    if (!allow(`og:${ip}`, 60, 60)) { res.writeHead(429); return res.end(); }
    const png = await ogImage(og[1]);
    if (!png) { res.writeHead(404); return res.end(); }
    return reply(req, res, 200, png, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' });
  }
  if (path.startsWith('/assets/') || /\.\w{2,5}$/.test(path) && !path.startsWith('/u/')) { res.writeHead(404); return res.end(); }
  const { status, html } = await renderPage(path);
  return reply(req, res, status, html, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
}

const server = createServer((req, res) => {
  handle(req, res).catch((e) => {
    if (!e.status) console.error(`${req.method} ${req.url} failed:`, e);
    if (res.headersSent) return res.destroy();
    return json(req, res, e.status ?? 500, { error: e.status ? e.message : 'Something went wrong on our side. Try again.' });
  });
});
server.requestTimeout = 30000;
attach(server);

await loadTemplate().catch(() => { console.error('The website has not been built. Run "npm run build" first.'); process.exit(1); });
await loadFiles();

// Matches live in this process. Any still marked active were cut off by a restart, so they end with no points.
await db.query("update matches set status = 'cancelled', finalized_at = now() where status = 'active'");
await db.query('delete from matchmaking_queue');
await db.query('update active_sessions set disconnected_at = now() where disconnected_at is null');
await dailyRanks();
setInterval(dailyRanks, 15 * 60000).unref();
setInterval(() => {
  db.query("delete from active_sessions where connected_at < now() - interval '30 days'").catch(() => {});
  db.query("update friend_challenges set status = 'expired' where status = 'open' and expires_at < now()").catch(() => {});
}, 3600000).unref();

server.listen(config.port, '0.0.0.0', () => console.log(`County Battle is running at ${config.publicUrl} (port ${config.port})`));

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  queue.clear();
  broadcast({ t: 'restarting' });
  // Give matches that are under way a chance to finish.
  const until = Date.now() + Number(process.env.SHUTDOWN_GRACE_MS ?? 20000);
  while (Date.now() < until && [...live.values()].some((m) => m.state !== 'finished')) await new Promise((r) => setTimeout(r, 500));
  await db.query("update matches set status = 'cancelled', finalized_at = now() where status = 'active'").catch(() => {});
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
