// Money comes in through Paystack (M-Pesa, Airtel Money or card): Ksh 149 once for a website link, or a donation of any size.
// A payment only counts after Paystack itself confirms the amount, currency and reference.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { db, one } from '../db.js';
import { allow, profileFor } from '../auth.js';
import { donationThanks, siteReceipt } from '../email.js';
import { register } from './api.js';
import { fail, readBody, readJson } from './kit.js';
import { DONATION, parseWebsite, WEBSITE_PRICE } from '../../shared/social.js';

const REF = /^c[bd]-[0-9a-f]{24}$/;
async function paystack(path, body) {
  let r;
  try {
    r = await fetch(config.paystackUrl + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${config.paystackSecret}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  } catch { fail(502, 'Paystack is not answering. Try again in a minute.'); }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.status) { console.error(`Paystack ${path.split('/').slice(0, 3).join('/')} answered ${r.status}: ${d?.message ?? ''}`); fail(502, 'The payment page could not be opened. Try again in a minute.'); }
  return d.data;
}
// Records an order, then asks Paystack for its checkout page.
async function checkout({ kind, profileId = null, email, shillings, website = null, back, purpose }) {
  if (!config.paystackSecret) fail(503, 'Payments are not open yet.');
  const reference = `${kind === 'donation' ? 'cd' : 'cb'}-${randomBytes(12).toString('hex')}`, amount = shillings * 100;
  await db.query('insert into payments (kind, profile_id, reference, amount, website) values ($1,$2,$3,$4,$5)', [kind, profileId, reference, amount, website]);
  const t = await paystack('/transaction/initialize', { email, amount, currency: 'KES', reference, callback_url: `${config.publicUrl}${back}`, metadata: { purpose } });
  if (!/^https:\/\/([\w-]+\.)*paystack\.(com|co)\//.test(t.authorization_url) && config.production) fail(502, 'The payment page could not be opened.');
  return { url: t.authorization_url };
}

// Safe to run many times: the browser and Paystack's webhook may both arrive.
async function settle(reference) {
  const order = await one('select id, kind, status, website, amount from payments where reference = $1', [reference]);
  if (!order) return null;
  if (order.status === 'paid') return 'paid';
  const t = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (t.status !== 'success') {
    if (['failed', 'abandoned', 'reversed'].includes(t.status)) await db.query("update payments set status = 'failed' where id = $1 and status = 'pending'", [order.id]);
    return t.status === 'failed' ? 'failed' : 'pending';
  }
  if (t.reference !== reference || Number(t.amount) !== order.amount || t.currency !== 'KES') { console.error(`Payment ${reference} did not match its order.`); return 'failed'; }
  const { rowCount } = await db.query("update payments set status = 'paid', paid_at = now(), channel = $2 where id = $1 and status <> 'paid'", [order.id, String(t.channel ?? '').slice(0, 40)]);
  if (order.kind === 'website') await db.query('update profiles p set website = coalesce(y.website, p.website), website_paid_at = now() from payments y where y.id = $1 and p.id = y.profile_id and p.website_paid_at is null', [order.id]);
  if (rowCount) { // only the first to arrive sends the receipt
    const to = t.customer?.email;
    if (order.kind === 'donation') donationThanks(to, order.amount / 100, reference); else siteReceipt(to, order.amount / 100, order.website, reference);
  }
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
    if (ctx.user.anonymous || !ctx.user.email) fail(403, 'Register with your email first, so you never lose what you paid for.');
    if (p.website_paid_at) fail(409, 'You have already paid. You can change your website below.');
    if (!allow(`pay:${p.id}`, 10, 3600)) fail(429, 'Too many tries. Wait a while, then try again.');
    let website;
    try { website = parseWebsite(b.website); } catch (e) { fail(400, e.message); }
    return [await checkout({ kind: 'website', profileId: p.id, email: ctx.user.email, shillings: WEBSITE_PRICE, website, back: '/me', purpose: 'Website link on County Battle' })];
  },
  'POST /api/website/confirm': async (ctx) => {
    const p = await buyer(ctx), b = await readJson(ctx.req);
    if (!allow(`confirm:${p.id}`, 40, 600)) fail(429, 'Wait a minute, then reload the page.');
    if (!REF.test(b.reference)) fail(400, 'Unknown payment.');
    if (!await one('select 1 from payments where reference = $1 and profile_id = $2', [b.reference, p.id])) fail(404, 'We could not find that payment.');
    return [{ status: await settle(b.reference) }];
  },
  // Anyone can donate, with or without an account.
  'POST /api/donate': async (ctx) => {
    const b = await readJson(ctx.req), shillings = Number(b.amount), email = String(b.email ?? '').trim();
    if (!Number.isInteger(shillings) || shillings < DONATION.min || shillings > DONATION.max) fail(400, `Choose a whole amount from Ksh ${DONATION.min} to Ksh ${DONATION.max.toLocaleString('en-GB')}.`);
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail(400, 'Type your email address. Paystack sends the receipt there.');
    if (!allow(`donate:${ctx.ip}`, 12, 3600)) fail(429, 'Too many tries. Wait a while, then try again.');
    return [await checkout({ kind: 'donation', email, shillings, back: '/donate', purpose: 'Donation to County Battle' })];
  },
  'POST /api/donate/confirm': async (ctx) => {
    const b = await readJson(ctx.req);
    if (!allow(`thanks:${ctx.ip}`, 60, 600)) fail(429, 'Wait a minute, then reload the page.');
    if (!/^cd-[0-9a-f]{24}$/.test(b.reference)) fail(400, 'Unknown payment.');
    const status = await settle(b.reference) ?? fail(404, 'We could not find that payment.');
    return [{ status, amount: (await one('select amount from payments where reference = $1', [b.reference])).amount / 100 }];
  },
  'POST /api/paystack/webhook': async (ctx) => {
    const body = await readBody(ctx.req, 200000);
    const sent = Buffer.from(String(ctx.req.headers['x-paystack-signature'] ?? ''), 'hex');
    const ours = config.paystackSecret ? createHmac('sha512', config.paystackSecret).update(body).digest() : null;
    if (!ours || sent.length !== ours.length || !timingSafeEqual(sent, ours)) fail(401, 'Bad signature.');
    let e;
    try { e = JSON.parse(body.toString()); } catch { fail(400, 'Bad body.'); }
    if (e.event === 'charge.success' && REF.test(e.data?.reference)) await settle(e.data.reference);
    return [{ ok: true }];
  },
});
