import { readFile } from 'node:fs/promises';
// Every live connection. One connection per player is "theirs"; a new tab takes over from the old one.
import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { db, gameConfig } from '../db.js';
import { nightAt } from '../../shared/night.js';
import { verifyToken, profileFor, clientIp, hash, allow } from '../auth.js';

// Changes with every new version of the site, so a page left open knows when it is out of date.
const BUILD = await readFile(new URL('../../dist/index.html', import.meta.url), 'utf8').then((t) => /index-([\w-]+)\.js/.exec(t)?.[1] ?? null, () => null);

export const players = new Map(); // profile id -> { profile, socket, ... }
const sockets = new Set();
const handlers = new Map();
export const on = (type, fn) => handlers.set(type, fn);
let onLeave = () => {}, onArrive = () => {};
export const onPresence = (arrive, leave) => { onArrive = arrive; onLeave = leave; };

export function send(target, msg) {
  const ws = target?.socket ?? target;
  if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
}
export const sendTo = (profileId, msg) => send(players.get(profileId), msg);
export const online = () => players.size;

export function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const ws of sockets) if (ws.readyState === 1) ws.send(data);
}

let lastOnline = -1;
setInterval(() => { if (online() !== lastOnline) { lastOnline = online(); broadcast({ t: 'online', n: lastOnline }); } }, 2000).unref();

export function attach(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    const origin = req.headers.origin;
    const ip = clientIp(req);
    if (new URL(req.url, 'http://x').pathname !== '/ws' || !config.origins.has(origin) || !allow(`ws:${ip}`, 120, 60)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => connected(ws, req, ip));
  });
  const beat = setInterval(() => {
    for (const ws of sockets) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 10000);
  beat.unref();
  return wss;
}

function connected(ws, req, ip) {
  sockets.add(ws);
  ws.alive = true;
  ws.id = randomUUID();
  ws.meta = { ip: hash(ip), device: hash(String(req.headers['user-agent'] ?? '')) };
  ws.on('pong', () => { ws.alive = true; });
  send(ws, { t: 'hello', online: online(), now: Date.now(), build: BUILD });
  gameConfig().then((cfg) => send(ws, { t: 'night', night: nightAt(cfg) })).catch(() => {});

  let count = 0, since = Date.now();
  ws.on('message', async (raw) => {
    ws.alive = true;
    if (Date.now() - since > 10000) { count = 0; since = Date.now(); }
    if (++count > 80) return ws.close(1008, 'Too many messages');
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;
    if (msg.t === 'ping') return send(ws, { t: 'pong', c: msg.c, s: Date.now() });
    try {
      if (msg.t === 'auth') return await authenticate(ws, msg.token);
      const player = players.get(ws.profileId);
      if (!player || player.socket !== ws) return send(ws, { t: 'error', code: 'auth', message: 'Create a profile to play.' });
      await handlers.get(msg.t)?.(player, msg);
    } catch (e) {
      console.error(`message "${msg.t}" failed:`, e);
      send(ws, { t: 'error', code: 'server', message: 'Something went wrong on our side. Try again.' });
    }
  });
  ws.on('close', () => {
    sockets.delete(ws);
    const p = players.get(ws.profileId);
    if (ws.sessionId) db.query('update active_sessions set disconnected_at = now() where id = $1', [ws.sessionId]).catch(() => {});
    if (p?.socket === ws) { players.delete(ws.profileId); onLeave(p); }
  });
  ws.on('error', () => {});
}

async function authenticate(ws, token) {
  const user = await verifyToken(token);
  const profile = user && await profileFor(user);
  if (!profile) return send(ws, { t: 'error', code: 'auth', message: 'Create a profile to play.' });
  if (ws.readyState !== 1) return;
  const old = players.get(profile.id);
  if (old && old.socket !== ws) {
    send(old, { t: 'replaced' });
    old.socket.close(4001, 'Opened in another tab');
  }
  ws.profileId = profile.id;
  const player = { profile, socket: ws, ip: ws.meta.ip, device: ws.meta.device };
  players.set(profile.id, player);
  send(ws, { t: 'ready', profileId: profile.id });
  onArrive(player);
  if (!ws.sessionId) {
    ws.sessionId = randomUUID();
    await db.query(
      `with seen as (update profiles set last_seen_at = now() where id = $2)
       insert into active_sessions (id, profile_id, ip_hash, device_hash) values ($1, $2, $3, $4)`,
      [ws.sessionId, profile.id, ws.meta.ip, ws.meta.device]).catch(() => {});
  }
}
