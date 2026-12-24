// Website links cost Ksh 149, paid once through Paystack (M-Pesa, Airtel Money or card).
// A payment only counts after Paystack itself confirms the amount, currency and reference.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { db, one } from '../db.js';
import { allow, profileFor } from '../auth.js';
import { register } from './api.js';
import { fail, readBody, readJson } from './kit.js';
import { parseWebsite, WEBSITE_PRICE } from '../../shared/social.js';

const CENTS = WEBSITE_PRICE * 100;
async function paystack(path, body) {
  let r;
  try {
    r = await fetch(config.paystackUrl + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${config.paystackSecret}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  } catch { fail(502, 'Paystack is not answering. Try again in a minute.'); }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.status) { console.error(`Paystack ${path.split('/').slice(0, 3).join('/')} answered ${r.status}: ${d?.message ?? ''}`); fail(502, 'The payment page could not be opened. Try again in a minute.'); }
  return d.data;
}

// Safe to run many times: the browser and Paystack's webhook may both arrive.
async function settle(reference) {
  const order = await one('select id, profile_id, status, website from payments where reference = $1', [reference]);
  if (!order) return null;
  if (order.status === 'paid') return 'paid';
  const t = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (t.status !== 'success') {
    if (['failed', 'abandoned', 'reversed'].includes(t.status)) await db.query("update payments set status = 'failed' where id = $1 and status = 'pending'", [order.id]);
    return t.status === 'failed' ? 'failed' : 'pending';
  }
  if (t.reference !== reference || Number(t.amount) !== CENTS || t.currency !== 'KES') { console.error(`Payment ${reference} did not match its order.`); return 'failed'; }
  await db.query(
    `with paid as (update payments set status = 'paid', paid_at = now(), channel = $2 where id = $1 and status <> 'paid' returning profile_id, website)
     update profiles p set website = coalesce(paid.website, p.website), website_paid_at = coalesce(p.website_paid_at, now()) from paid where p.id = paid.profile_id`, [order.id, String(t.channel ?? '').slice(0, 40)]);
  return 'paid';
}

const buyer = async (ctx) => {
  const p = (ctx.user && await profileFor(ctx.user.userId)) || fail(401, 'Create an account first.');
  if (p.status !== 'active') fail(403, 'Your account is suspended.');
  return p;
};
register({
  'POST /api/website/pay': async (ctx) => {
    const p = await buyer(ctx), b = await readJson(ctx.req);
    if (!config.paystackSecret) fail(503, 'Website links are not on sale yet.');
    if (ctx.user.anonymous || !ctx.user.email) fail(403, 'Register with your email first, so you never lose what you paid for.');
    if (p.website_paid_at) fail(409, 'You have already paid. You can change your website below.');
    if (!allow(`pay:${p.id}`, 10, 3600)) fail(429, 'Too many tries. Wait a while, then try again.');
    let site;
    try { site = parseWebsite(b.website); } catch (e) { fail(400, e.message); }
    const reference = `cb-${randomBytes(12).toString('hex')}`;
    await db.query('insert into payments (profile_id, reference, amount, website) values ($1,$2,$3,$4)', [p.id, reference, CENTS, site]);
    const t = await paystack('/transaction/initialize', { email: ctx.user.email, amount: CENTS, currency: 'KES', reference, callback_url: `${config.publicUrl}/me`, metadata: { purpose: 'Website link on County Battle', username: p.username } });
    if (!/^https:\/\/([\w-]+\.)*paystack\.(com|co)\//.test(t.authorization_url) && config.production) fail(502, 'The payment page could not be opened.');
    return [{ url: t.authorization_url }];
  },
  'POST /api/website/confirm': async (ctx) => {
    const p = await buyer(ctx), b = await readJson(ctx.req);
    if (!allow(`confirm:${p.id}`, 40, 600)) fail(429, 'Wait a minute, then reload the page.');
    const ref = /^cb-[0-9a-f]{24}$/.test(b.reference) ? b.reference : fail(400, 'Unknown payment.');
    if (!await one('select 1 from payments where reference = $1 and profile_id = $2', [ref, p.id])) fail(404, 'We could not find that payment.');
    return [{ status: await settle(ref) }];
  },
  'POST /api/paystack/webhook': async (ctx) => {
    const body = await readBody(ctx.req, 200000);
    const sent = Buffer.from(String(ctx.req.headers['x-paystack-signature'] ?? ''), 'hex');
    const ours = config.paystackSecret ? createHmac('sha512', config.paystackSecret).update(body).digest() : null;
    if (!ours || sent.length !== ours.length || !timingSafeEqual(sent, ours)) fail(401, 'Bad signature.');
    let e;
    try { e = JSON.parse(body.toString()); } catch { fail(400, 'Bad body.'); }
    if (e.event === 'charge.success' && /^cb-[0-9a-f]{24}$/.test(e.data?.reference)) await settle(e.data.reference);
    return [{ ok: true }];
  },
});
