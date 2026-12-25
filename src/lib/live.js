// The WebSocket: reconnects by itself, signs in, and keeps a clock that matches the server's.
import { token, hasSession } from './net.js';

const listeners = new Set();
export const listen = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = (m) => listeners.forEach((fn) => fn(m));

let ws, tries = 0, retry, offset = 0, bestTrip = Infinity, stopped = false;
export const live = { night: null, online: null, ready: false, connected: false };
export const serverNow = () => Date.now() + offset;
export const send = (m) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };

export function connect() {
  clearTimeout(retry);
  stopped = false;
  if (ws && ws.readyState < 2) return;
  const sock = ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws');
  sock.onopen = () => {
    tries = 0; bestTrip = Infinity; live.connected = true;
    for (let i = 0; i < 5; i++) setTimeout(() => { if (ws === sock) send({ t: 'ping', c: performance.now() }); }, i * 180);
    signIn();
    emit({ t: 'open' });
  };
  sock.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.t === 'pong') {
      const trip = performance.now() - m.c;
      if (trip < bestTrip) { bestTrip = trip; offset = m.s + trip / 2 - Date.now(); }
      return;
    }
    if (m.t === 'hello') live.online = m.online;
    if (m.t === 'night') live.night = m.night;
    if (m.t === 'online') live.online = m.n;
    if (m.t === 'ready') live.ready = true;
    if (m.t === 'replaced') stopped = true;
    emit(m);
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    live.ready = live.connected = false;
    emit({ t: 'closed' });
    if (!stopped) retry = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
  };
}
export async function signIn() {
  if (!hasSession()) return;
  const t = await token().catch(() => null);
  if (t) send({ t: 'auth', token: t });
}
export function reconnect() { stopped = false; ws?.close(); ws = null; connect(); }

setInterval(() => { if (document.visibilityState === 'visible') send({ t: 'ping', c: performance.now() }); }, 25000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !stopped && (!ws || ws.readyState > 1)) connect(); });
addEventListener('online', () => { if (!stopped) connect(); });
