import { createRemoteJWKSet, jwtVerify, decodeProtectedHeader } from 'jose';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import { db, one, tx } from './db.js';

const jwks = createRemoteJWKSet(new URL(`${config.supabaseUrl}/auth/v1/.well-known/jwks.json`));

// Guests hold a long random key made by their own browser. We only ever store its fingerprint.
const GUEST = /^g\.[A-Za-z0-9_-]{43}$/, SESSION = /^a\.[A-Za-z0-9_-]{43}$/, STAY = "interval '90 days'";
const fingerprint = (text) => createHash('sha256').update(text).digest('hex');
const PROFILE = 'id, username, county_id, avatar, banner, role_badge, showcase, website, website_paid_at, welcomed_at, county_changed_at, show_social, allow_indexing, status, status_reason, queue_blocked_until, created_at';
// Checks a guest key, one of our own login keys, or a Supabase access token. Returns { userId, guestKey, email, anonymous } or null.
export async function verifyToken(token) {
  if (typeof token === 'string' && GUEST.test(token)) return { userId: null, guestKey: fingerprint(token), email: null, anonymous: true };
  if (typeof token === 'string' && SESSION.test(token)) {
    // The login, the player and the admin check in one trip to the database.
    const s = await one(`select a.id as account_id, a.email, s.expires_at, exists(select 1 from private.admins x where x.auth_user_id = a.id) as admin, ${PROFILE.split(', ').map((c) => `p.${c}`).join(', ')}
      from private.login_sessions s join private.accounts a on a.id = s.account_id left join profiles p on p.auth_user_id = a.id and p.status <> 'deleted' where s.token_hash = $1 and s.expires_at > now()`, [fingerprint(token)]);
    if (s && s.expires_at - Date.now() < 60 * 86400000) db.query(`update private.login_sessions set expires_at = now() + ${STAY} where token_hash = $1`, [fingerprint(token)]).catch(() => {});
    if (!s) return null;
    const { account_id, email, expires_at, admin, ...profile } = s;
    return { userId: account_id, email, anonymous: false, own: true, admin, profile: profile.id ? profile : null };
  }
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

export const profileFor = async (user) => user.profile ?? one(
  `select ${PROFILE}
   from profiles where ${user.guestKey ? 'id = (select profile_id from private.guest_keys where key_hash = $1)' : 'auth_user_id = $1'} and status <> 'deleted'`, [user.guestKey ?? user.userId]);

// Someone proved an email is theirs. If they asked for it while playing as a guest, that guest profile becomes theirs.
export const claimGuest = (user) => tx(async (c) => {
  const { rows: [claim] } = await c.query('delete from private.email_claims where email = lower($1) returning profile_id, expires_at > now() as good', [user.email]);
  if (!claim?.good) return null;
  const { rows: [p] } = await c.query("update profiles set auth_user_id = $2 where id = $1 and auth_user_id is null and status <> 'deleted' returning id", [claim.profile_id, user.userId]);
  if (p) await c.query('delete from private.guest_keys where profile_id = $1', [p.id]);
  return p;
});

// Email login. A six-digit code is good for ten minutes and five tries.
const codeHash = (email, code) => createHmac('sha256', fingerprint(email)).update(code).digest('hex');
export async function newCode(email) {
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  await db.query("insert into private.login_codes (email, code_hash, expires_at) values ($1,$2, now() + interval '10 minutes') on conflict (email) do update set code_hash = $2, tries = 0, expires_at = now() + interval '10 minutes'", [email, codeHash(email, code)]);
  return code;
}
// Gives back a login key for the browser, or null if the code is wrong, old or used up.
export async function useCode(email, code) {
  const row = await one('update private.login_codes set tries = tries + 1 where email = $1 and expires_at > now() and tries < 5 returning code_hash', [email]);
  if (!row || !timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(codeHash(email, code)))) return null;
  const token = `a.${randomBytes(32).toString('base64url')}`;
  return tx(async (c) => {
    if (!(await c.query('delete from private.login_codes where email = $1 returning 1', [email])).rowCount) return null;
    const { rows: [a] } = await c.query('insert into private.accounts (email) values ($1) on conflict (email) do update set email = $1 returning id', [email]);
    await c.query(`insert into private.login_sessions (token_hash, account_id, expires_at) values ($1,$2, now() + ${STAY})`, [fingerprint(token), a.id]);
    return token;
  });
}
export const endSession = (token) => db.query('delete from private.login_sessions where token_hash = $1', [fingerprint(String(token))]);

// Admins are the emails in ADMIN_EMAILS, once they log in with a code from their own inbox.
export const isAdmin = async (user) =>
  !!user && !user.anonymous && (user.own === true && config.adminEmails.includes(user.email)) || !!user && !user.anonymous && (user.admin ?? !!(await one('select 1 from private.admins where auth_user_id = $1', [user.userId])));

// Whether a code for the admin page may be sent to this address.
export const isAdminEmail = async (email) => config.adminEmails.includes(email)
  || !!(await one('select 1 from private.admins x join private.accounts a on a.id = x.auth_user_id where a.email = $1', [email]));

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
