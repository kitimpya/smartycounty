import { randomBytes } from 'node:crypto';
import { SITE_URL } from '../shared/site.js';

const env = process.env;
if (env.NODE_ENV !== 'production') { try { process.loadEnvFile?.(); } catch { /* no .env file */ } }

const need = (key) => {
  if (!env[key]) { console.error(`Missing environment variable ${key}. See .env.example.`); process.exit(1); }
  return env[key];
};
const url = (key, fallback) => (env[key] || fallback).replace(/\/+$/, '');

export const config = {
  production: env.NODE_ENV === 'production',
  port: Number(env.PORT || 3000),
  databaseUrl: need('DATABASE_URL'),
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
  if (!config.paystackSecret) console.warn('PAYSTACK_SECRET_KEY is not set. Players cannot buy website links.');
  if (!env.HASH_SECRET) console.warn('HASH_SECRET is not set. Duplicate-account checks reset on every restart.');
}
