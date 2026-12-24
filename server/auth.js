import { createRemoteJWKSet, jwtVerify, decodeProtectedHeader } from 'jose';
import { createHash, createHmac } from 'node:crypto';
import { config } from './config.js';
import { one, tx } from './db.js';

const jwks = createRemoteJWKSet(new URL(`${config.supabaseUrl}/auth/v1/.well-known/jwks.json`));

// Guests hold a long random key made by their own browser. We only ever store its fingerprint.
const GUEST = /^g\.[A-Za-z0-9_-]{43}$/;
// Checks a guest key or a Supabase access token. Returns { userId, guestKey, email, anonymous } or null.
export async function verifyToken(token) {
  if (typeof token === 'string' && GUEST.test(token)) return { userId: null, guestKey: createHash('sha256').update(token).digest('hex'), email: null, anonymous: true };
  if (typeof token !== 'string' || token.length < 20 || token.length > 5000) return null;
  try {
    if (decodeProtectedHeader(token).alg?.startsWith('HS')) return await askSupabase(token);
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `${config.supabaseUrl}/auth/v1`, audience: 'authenticated', algorithms: ['ES256', 'RS256', 'EdDSA'],
    });
    return { userId: payload.sub, email: payload.email || null, anonymous: payload.is_anonymous === true };
  } catch { return null; }
}

// Projects that still sign with the old shared secret: let Supabase check the token.
async function askSupabase(token) {
  const r = await fetch(`${config.supabaseUrl}/auth/v1/user`, { headers: { apikey: config.supabaseKey, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const u = await r.json();
  return { userId: u.id, email: u.email || null, anonymous: u.is_anonymous === true };
}

export const profileFor = (user) => one(
  `select id, username, county_id, avatar, banner, role_badge, showcase, website, website_paid_at, welcomed_at, county_changed_at, show_social, allow_indexing, status, status_reason, queue_blocked_until, created_at
   from profiles where ${user.guestKey ? 'id = (select profile_id from private.guest_keys where key_hash = $1)' : 'auth_user_id = $1'} and status <> 'deleted'`, [user.guestKey ?? user.userId]);

// Someone proved an email is theirs. If they asked for it while playing as a guest, that guest profile becomes theirs.
export const claimGuest = (user) => tx(async (c) => {
  const { rows: [claim] } = await c.query('delete from private.email_claims where email = lower($1) returning profile_id, expires_at > now() as good', [user.email]);
  if (!claim?.good) return null;
  const { rows: [p] } = await c.query("update profiles set auth_user_id = $2 where id = $1 and auth_user_id is null and status <> 'deleted' returning id", [claim.profile_id, user.userId]);
  if (p) await c.query('delete from private.guest_keys where profile_id = $1', [p.id]);
  return p;
});

export const isAdmin = async (user) =>
  !!user && !user.anonymous && !!(await one('select 1 from private.admins where auth_user_id = $1', [user.userId]));

export async function checkHuman(token, ip) {
  if (!config.turnstileSecret) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: config.turnstileSecret, response: token, remoteip: ip }), signal: AbortSignal.timeout(8000),
    });
    return (await r.json()).success === true;
  } catch { return false; }
}

export const hash = (value) => createHmac('sha256', config.hashSecret).update(String(value)).digest('hex').slice(0, 24);

// The address the proxy saw, not whatever the visitor claims.
export function clientIp(req) {
  const chain = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return (config.trustProxy && chain.at(-config.trustProxy)) || req.socket.remoteAddress || 'unknown';
}

const buckets = new Map();
export function allow(key, max, perSeconds) {
  const now = Date.now(), b = buckets.get(key);
  if (!b || now > b.until) { buckets.set(key, { n: 1, until: now + perSeconds * 1000 }); return true; }
  return ++b.n <= max;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now > b.until) buckets.delete(k); }, 60000).unref();
