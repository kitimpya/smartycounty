// Sessions and requests. Guests use a random key kept in this browser. People who log in get a key from our server.
import { store } from './dom.js';
import { forget } from './saved.js';

export const cfg = JSON.parse(document.getElementById('cfg')?.textContent || '{}');
const account = () => store.get('account');
export const token = async () => account() ?? store.get('guest');
export const hasSession = () => !!(account() || store.get('guest'));

// A guest needs no sign-up: 256 random bits that only this browser knows.
export function startSession() {
  if (hasSession()) return;
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  store.set('guest', `g.${key}`);
}
// One step for new and returning players: we email a six-digit code.
export const sendCode = (email, admin) => api('login/code', { method: 'POST', body: { email, admin }, auth: false });
export async function useCode(email, code) { store.set('account', (await api('login', { method: 'POST', body: { email, code }, auth: false })).key); }
export function signOut() { if (account()) api('logout', { method: 'POST', body: {} }).catch(() => {}); store.set('account', null); forget(); }

export const changes = { n: 0 }; // goes up with every request that changes something
export async function api(path, { method = 'GET', body, auth = true } = {}) {
  if (method !== 'GET') changes.n++;
  const t = auth ? await token() : null;
  let r;
  try {
    r = await fetch('/api/' + path, { method, headers: { ...(t && { authorization: `Bearer ${t}` }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch { throw new Error('You seem to be offline. Check your connection and try again.'); }
  const data = await r.json().catch(() => ({}));
  if (method !== 'GET') changes.n++;
  if (!r.ok) { const e = new Error(data.error || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
  return data;
}
export async function download(path) {
  const r = await fetch('/api/' + path, { headers: { authorization: `Bearer ${await token()}` } });
  if (!r.ok) throw new Error('The file could not be downloaded.');
  return { blob: await r.blob(), name: /filename="(.+?)"/.exec(r.headers.get('content-disposition'))?.[1] ?? 'download' };
}
export function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
