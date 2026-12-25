import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { db, stayReady } from './db.js';
import { verifyToken, clientIp, allow } from './auth.js';
import { attach, broadcast } from './game/hub.js';
import { queue } from './game/lobby.js';
import { live } from './game/match.js';
import { startReminders } from './push.js';
import { dailyRanks, keepBoards } from './rankings.js';
import { handleApi } from './http/api.js';
import './http/admin.js';
import './http/pay.js';
import { loadTemplate, renderPage } from './http/pages.js';
import { llms, robots, sitemap } from './http/seo.js';
import { ogImage } from './http/og.js';
import { avatarImage } from './http/avatar.js';
import { validLook } from '../shared/wardrobe.js';
import { SECURITY, reply, json } from './http/kit.js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };

// Files are read from disk as they are asked for. The build has already compressed the text ones.
const files = new Map();
async function loadFiles() {
  for (const f of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || /\.(html|br|gz)$/.test(f.name)) continue;
    const path = join(f.parentPath, f.name), size = async (x) => (await stat(path + x).catch(() => null))?.size;
    files.set('/' + relative(dist, path).split(sep).join('/'), { path, type: TYPES[extname(f.name)] ?? 'application/octet-stream', size: await size(''), br: await size('.br'), gz: await size('.gz') });
  }
}
function stream(req, res, path, headers) {
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  return pipeline(createReadStream(path), res).catch(() => res.destroy());
}
const KEEP = [[/^\/(assets|fonts)\//, 'public, max-age=31536000, immutable'], [/^\/sw\.js$/, 'no-cache'], [/^\/(art|wear|audio|cards|flags|world)\//, 'public, max-age=2592000']];
function serveFile(req, res, path, f) {
  const accept = req.headers['accept-encoding'] ?? '', way = f.br && /\bbr\b/.test(accept) ? 'br' : f.gz && /\bgzip\b/.test(accept) ? 'gz' : null;
  return stream(req, res, way ? `${f.path}.${way}` : f.path, { 'content-type': f.type, 'content-length': way ? f[way] : f.size, 'cache-control': KEEP.find(([re]) => re.test(path))?.[1] ?? 'public, max-age=86400', ...(f.br && { vary: 'accept-encoding' }), ...(way && { 'content-encoding': way === 'br' ? 'br' : 'gzip' }) });
}
const servePicture = (req, res, p, seconds) => stream(req, res, p.path, { 'content-type': p.type, 'content-length': p.size, 'cache-control': `public, max-age=${seconds}` });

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
    const open = path.startsWith('/api/leaderboard/') || path === '/api/home'; // the same for everyone, so no login check
    const bearer = !open && /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    const user = bearer ? await verifyToken(bearer) : null;
    return handleApi({ req, res, path, q: url.searchParams, ip, user });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  const file = files.get(path);
  if (file) return serveFile(req, res, path, file);
  if (path === '/robots.txt') return reply(req, res, 200, robots(), { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' });
  const map = /^\/sitemap(?:-([a-z]+))?\.xml$/.exec(path);
  if (map) {
    const xml = await sitemap(map[1]);
    if (!xml) { res.writeHead(404); return res.end(); }
    return reply(req, res, 200, xml, { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' });
  }
  if (path === '/llms.txt') return reply(req, res, 200, llms(), { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' });
  // One address for each page: common misspellings and extra slashes go to the real one.
  const real = path === '/llm.txt' ? '/llms.txt' : path === '/index.html' ? '/' : /^\/[^/\\].*\/$/.test(url.pathname) ? path : null;
  if (real) { res.writeHead(301, { location: real + url.search }); return res.end(); }
  const look = /^\/avatar\/([0-9a-z]{12})(-face)?\.webp$/.exec(path);
  if (look) {
    if (!validLook(look[1])) { res.writeHead(404); return res.end(); }
    if (!allow(`avatar:${ip}`, 1500, 60)) { res.writeHead(429); return res.end(); }
    return servePicture(req, res, await avatarImage(look[1], look[2] ? 'face' : 'full'), 2592000);
  }
  const og = /^\/og\/(\w+)\.png$/.exec(path);
  if (og) {
    if (!allow(`og:${ip}`, 60, 60)) { res.writeHead(429); return res.end(); }
    const png = await ogImage(og[1]);
    if (!png) { res.writeHead(404); return res.end(); }
    return servePicture(req, res, png, 86400);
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

// Says plainly what is wrong with the database settings, without ever printing the password.
await db.query('select 1 from questions limit 1').catch((e) => {
  const why = e.code === '28P01' || /password authentication|SASL/i.test(e.message) ? 'the password in DATABASE_URL is wrong. Reset it in Supabase > Database > Settings, then paste the new one.'
    : /tenant or user not found|ENOTFOUND/i.test(`${e.message} ${e.code}`) ? 'the user name or host in DATABASE_URL is wrong. Copy the address again from Supabase > Connect > Session pooler.'
      : /ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|timeout/i.test(`${e.message} ${e.code}`) ? 'the database cannot be reached. Use the Session pooler address from Supabase > Connect, not the direct one.'
        : e.code === '42P01' ? 'the database has no County Battle tables. Check that DATABASE_URL is for the right project.' : e.message;
  console.error(`The database did not open: ${why}`);
  process.exit(1);
});

// Matches live in this process. Any still marked active were cut off by a restart, so they end with no points.
await db.query("update matches set status = 'cancelled', finalized_at = now() where status = 'active'");
await db.query('delete from matchmaking_queue');
await db.query('update active_sessions set disconnected_at = now() where disconnected_at is null');
await dailyRanks();
await stayReady();
await keepBoards();
startReminders();
setInterval(dailyRanks, 15 * 60000).unref();
setInterval(() => {
  db.query("delete from active_sessions where connected_at < now() - interval '30 days'").catch(() => {});
  db.query('delete from private.login_sessions where expires_at < now()').catch(() => {});
  db.query('delete from private.login_codes where expires_at < now()').catch(() => {});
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
