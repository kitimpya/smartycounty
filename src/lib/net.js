// Sessions and requests. Guests use a random key kept in this browser. Accounts use Supabase Auth, called directly,
// which avoids shipping its whole library to phones.
import { store } from './dom.js';

export const cfg = JSON.parse(document.getElementById('cfg')?.textContent || '{}');
let session = store.get('session');
let renewing = null;

const keep = (s) => { session = s && { access: s.access_token, refresh: s.refresh_token, until: Date.now() + (s.expires_in - 60) * 1000 }; store.set('session', session); };
export const hasSession = () => !!session || !!store.get('guest');
export const signOut = () => { keep(null); };

async function authCall(path, body, method = 'POST', token) {
  let r;
  try {
    r = await fetch(`${cfg.supabaseUrl}/auth/v1/${path}`, { method, headers: { apikey: cfg.supabaseKey, 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
  } catch { throw new Error('You seem to be offline. Check your connection and try again.'); }
  const data = await r.json().catch(() => ({}));
  if (r.ok) return data;
  const code = data.error_code || data.code;
  const err = new Error({
    over_request_rate_limit: 'Too many people are joining from your network. Try again in a few minutes.',
    over_email_send_rate_limit: 'Too many emails sent. Wait a few minutes, then try again.',
    email_exists: 'That email already belongs to another player.',
    otp_disabled: 'New accounts are closed right now. You can still play as a guest.', signup_disabled: 'New accounts are closed right now. You can still play as a guest.', otp_expired: 'That code is wrong or too old. Check it, or ask for a new one.',
    email_address_invalid: 'That email address does not look right.', validation_failed: 'That email address does not look right.',
  }[code] || 'That did not work. Try again.');
  err.status = r.status;
  throw err;
}

// A guest needs no sign-up: 256 random bits that only this browser knows.
export async function startSession() {
  if (await token()) return;
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  store.set('guest', `g.${key}`);
}

export async function token() {
  if (!session) return store.get('guest');
  if (Date.now() < session.until) return session.access;
  // Two tabs may renew together. Whichever saved last has the working session.
  renewing ??= (async () => {
    const latest = store.get('session');
    if (latest && latest.until > Date.now()) { session = latest; return; }
    try { keep(await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh })); } catch (e) {
      if (e.status === 400 || e.status === 401 || e.status === 403) {
        await new Promise((r) => setTimeout(r, 800));
        const other = store.get('session');
        if (other && other.until > Date.now()) session = other; else keep(null);
      } else throw e;
    }
  })().finally(() => { renewing = null; });
  await renewing;
  return session?.access ?? store.get('guest');
}

const back = () => encodeURIComponent(location.origin + '/me');
// One step for new and returning players: Supabase emails a code, with a link that does the same.
export const sendCode = (email) => authCall(`otp?redirect_to=${back()}`, { email, create_user: true });
export const useCode = async (email, code) => keep(await authCall('verify', { type: 'email', email, token: code }));

// Links in Supabase emails come back with the session after the # sign.
export function takeSessionFromUrl() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('access_token') && !h.has('error_description')) return null;
  history.replaceState(null, '', location.pathname + location.search);
  if (h.has('error_description')) return { error: 'That link has expired or was already used. Ask for a new one.' };
  keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: Number(h.get('expires_in')) || 3600 });
  return { ok: true };
}

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const t = auth ? await token() : null;
  let r;
  try {
    r = await fetch('/api/' + path, { method, headers: { ...(t && { authorization: `Bearer ${t}` }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch { throw new Error('You seem to be offline. Check your connection and try again.'); }
  const data = await r.json().catch(() => ({}));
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
