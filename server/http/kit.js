import { brotliCompress, gzip, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from '../config.js';

const br = promisify(brotliCompress), gz = promisify(gzip);
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
export const fail = (status, message) => { throw new HttpError(status, message); };

export async function squeeze(buf, accept = '', best = false) {
  if (buf.length < 900) return { body: buf };
  if (/\bbr\b/.test(accept)) return { body: await br(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: best ? 11 : 4 } }), encoding: 'br' };
  if (/\bgzip\b/.test(accept)) return { body: await gz(buf), encoding: 'gzip' };
  return { body: buf };
}

export async function reply(req, res, status, content, headers = {}) {
  const { body, encoding } = headers['content-type']?.startsWith('image/') ? { body: content } : await squeeze(Buffer.from(content), req.headers['accept-encoding']);
  if (res.writableEnded) return;
  res.writeHead(status, { ...headers, vary: 'accept-encoding, origin', 'content-length': body.length, ...(encoding && { 'content-encoding': encoding }) });
  res.end(req.method === 'HEAD' ? undefined : body);
}
export const json = (req, res, status, data, cache = 'no-store') =>
  reply(req, res, status, JSON.stringify(data ?? { ok: true }), { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'x-robots-tag': 'noindex' });

export async function readBody(req, limit = 20000) {
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) fail(413, 'That is too large.'); chunks.push(c); }
  return Buffer.concat(chunks);
}
export async function readJson(req, limit) {
  if (!/^application\/json/.test(req.headers['content-type'] ?? '')) fail(415, 'Send JSON.');
  const body = await readBody(req, limit);
  try {
    const v = JSON.parse(body.toString() || '{}');
    if (!v || typeof v !== 'object') throw 0;
    return v;
  } catch { return fail(400, 'That request could not be read.'); }
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const G = config.gtmId ? ' https://*.googletagmanager.com' : '', GA = config.gtmId ? ' https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.google.com' : '';
const ws = config.publicUrl.replace(/^http/, 'ws');
export const SECURITY = {
  'content-security-policy': [
    "default-src 'self'", `script-src 'self' https://challenges.cloudflare.com${G}`, 'frame-src https://challenges.cloudflare.com',
    `connect-src 'self' ${ws} ${config.supabaseUrl}${GA}`, "style-src 'self' 'unsafe-inline'", `img-src 'self' data: blob:${GA}`,
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '),
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'cross-origin-opener-policy': 'same-origin',
  ...(config.publicUrl.startsWith('https') && { 'strict-transport-security': 'max-age=31536000' }),
};
// Lets one known script run from inside the page, by its fingerprint.
export const allowInline = (code) => { SECURITY['content-security-policy'] = SECURITY['content-security-policy'].replace("script-src 'self'", `script-src 'self' 'sha256-${createHash('sha256').update(code).digest('base64')}'`); };
