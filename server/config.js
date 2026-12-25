import { randomBytes } from 'node:crypto';
import { CONTACT_EMAIL, SITE_URL } from '../shared/site.js';

const env = process.env;
if (env.NODE_ENV !== 'production') { try { process.loadEnvFile?.(); } catch { /* no .env file */ } }

// Forgives values pasted with spaces or quote marks around them.
for (const k of ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'PUBLIC_URL', 'PAYSTACK_SECRET_KEY', 'RESEND_API_KEY', 'MAIL_FROM', 'ADMIN_EMAILS', 'HASH_SECRET', 'TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY']) if (env[k]) env[k] = env[k].trim().replace(/^(['"])(.*)\1$/, '$2').trim();
const missing = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'].filter((k) => !env[k]);
if (missing.length) { console.error(`Add ${missing.length > 1 ? 'these environment variables' : 'this environment variable'}, then deploy again: ${missing.join(', ')}. The README says where to find each one.`); process.exit(1); }
const need = (key) => env[key];

// Passwords may contain signs such as # or @ that have a meaning in an address, so they are encoded here.
export function databaseAddress(raw) {
  const m = /^(postgres(?:ql)?:\/\/[^:/@]+:)(.*)(@[^@/]+(?:\/.*)?)$/.exec(raw);
  if (!m && /^postgres(ql)?:\/\/[^:/@]+@[^@/]+/.test(raw)) return raw; // a local database with no password
  if (!m) throw new Error('DATABASE_URL should look like postgresql://USER:PASSWORD@HOST:5432/postgres. Copy it from Supabase > Connect > Session pooler.');
  if (/^\[.*\]$/.test(m[2]) || /YOUR.?(DATABASE.?)?PASSWORD/i.test(m[2])) throw new Error('DATABASE_URL still has the placeholder in it. Replace it, brackets included, with your real database password.');
  let plain = m[2];
  try { plain = decodeURIComponent(m[2]); } catch { /* it was not encoded */ }
  return m[1] + encodeURIComponent(plain) + m[3];
}
const database = () => { try { return databaseAddress(need('DATABASE_URL')); } catch (e) { console.error(e.message); return process.exit(1); } };
const url = (key, fallback) => (env[key] || fallback).replace(/\/+$/, '');

export const config = {
  production: env.NODE_ENV === 'production',
  port: Number(env.PORT || 3000),
  databaseUrl: database(),
  databaseCa: (env.DATABASE_CA_CERT || '').replace(/\\n/g, '\n'),
  databaseSsl: env.DATABASE_SSL !== 'off',
  supabaseUrl: need('SUPABASE_URL').replace(/\/+$/, ''),
  supabaseKey: need('SUPABASE_PUBLISHABLE_KEY'),
  publicUrl: url('PUBLIC_URL', env.NODE_ENV === 'production' ? SITE_URL : `http://localhost:${env.PORT || 3000}`),
  allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
  trustProxy: Number(env.TRUST_PROXY ?? 1),
  turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
  turnstileSecret: env.TURNSTILE_SECRET_KEY || '',
  // Paystack takes the Ksh 149 for website links. Without the key, that option is hidden.
  paystackSecret: env.PAYSTACK_SECRET_KEY || '',
  paystackUrl: url('PAYSTACK_API_URL', 'https://api.paystack.co'),
  // Resend sends the welcome email and receipts. The address must belong to a domain verified in Resend.
  resendKey: env.RESEND_API_KEY || '',
  resendUrl: url('RESEND_API_URL', 'https://api.resend.com'),
  mailFrom: env.MAIL_FROM || `County Battle <${CONTACT_EMAIL}>`,
  contact: CONTACT_EMAIL,
  // Extra push services, only for tests.
  pushHosts: new Set((env.PUSH_HOSTS || '').split(',').filter(Boolean)),
  // Who may open /admin, separated by commas. They log in there with a code sent to that email.
  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  // Google Tag Manager. Set GTM_ID to nothing to switch analytics off. It never runs on a test address.
  gtmId: env.GTM_ID ?? 'GTM-W86T78QV',
  // Turns IP addresses into codes that cannot be read back. Set it, or the codes change on every restart.
  hashSecret: env.HASH_SECRET || randomBytes(16).toString('hex'),
};
if (!config.publicUrl.startsWith('https://') || !/^GTM-[A-Z0-9]+$/.test(config.gtmId)) config.gtmId = '';
config.origins = new Set([config.publicUrl, ...config.allowedOrigins]);

if (config.production) {
  if (/localhost|127\.0\.0\.1/.test(config.publicUrl)) console.warn('PUBLIC_URL points at localhost. Share links and live play will use the wrong address.');
  if (!config.turnstileSecret) console.warn('Turnstile keys are not set. New profiles are created without a human check.');
  if (!config.paystackSecret) console.warn('PAYSTACK_SECRET_KEY is not set. Donations and website links are closed.');
  if (!config.resendKey) console.warn('RESEND_API_KEY is not set. Nobody can log in with an email, and receipts are not sent.');
  if (!config.adminEmails.length) console.warn('ADMIN_EMAILS is not set. Nobody can open /admin.');
  if (!env.HASH_SECRET) console.warn('HASH_SECRET is not set. Duplicate-account checks reset on every restart.');
}
