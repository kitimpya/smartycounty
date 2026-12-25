// Reminders for people who switched them on: at most two a day, quiz night in the evening and county news at midday.
import * as webpush from 'web-push';
import { config } from './config.js';
import { db, one, many, gameConfig } from './db.js';
import { countyBoard } from './rankings.js';
import { streakOf } from './daily.js';
import { nightAt, clock } from '../shared/night.js';

let keys = null;
export async function publicKey() {
  if (!keys) {
    const read = () => one('select public_key, private_key from private.push_keys');
    let row = await read();
    if (!row) {
      const made = webpush.generateVAPIDKeys();
      await db.query('insert into private.push_keys (public_key, private_key) values ($1,$2) on conflict do nothing', [made.publicKey, made.privateKey]);
      row = await read();
    }
    keys = { subject: `mailto:${config.contact}`, publicKey: row.public_key, privateKey: row.private_key };
  }
  return keys.publicKey;
}

// Our server only ever calls the push services of the browsers themselves.
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
export function validSubscription(s) {
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== 'https:' || s.endpoint.length > 1000 || !(HOSTS.test(u.hostname) && !u.port || config.pushHosts.has(u.host))) return false;
    return Buffer.from(String(s.keys.p256dh), 'base64url').length === 65 && Buffer.from(String(s.keys.auth), 'base64url').length === 16;
  } catch { return false; }
}

async function send(sub, message, ttl) {
  await publicKey();
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(message), { vapidDetails: keys, TTL: ttl, urgency: 'normal', timeout: 10000 });
    return true;
  } catch (e) {
    // The person turned it off or removed the browser.
    if (e.statusCode === 404 || e.statusCode === 410) await db.query('delete from private.push_subscriptions where endpoint = $1', [sub.endpoint]).catch(() => {});
    else console.error('reminder not delivered:', e.statusCode ?? e.code ?? e.message);
    return false;
  }
}
async function sendAll(subs, make, ttl) {
  let sent = 0, i = 0;
  const work = async () => { while (i < subs.length) { const s = subs[i++], m = await make(s).catch(() => null); if (m && await send(s, m, ttl)) sent++; } };
  await Promise.all(Array.from({ length: 6 }, work));
  return sent;
}
const subscribers = (kind) => many(`select s.endpoint, s.p256dh, s.auth, s.profile_id, p.county_id from private.push_subscriptions s join profiles p on p.id = s.profile_id where s.${kind} and p.status = 'active'`);
// Only one server, and only once a day, gets to send each kind.
const claim = (kind, day) => one('insert into private.push_log (kind, day) values ($1,$2) on conflict do nothing returning kind', [kind, day]);
const done = (kind, day, sent) => db.query('update private.push_log set sent = $3 where kind = $1 and day = $2', [kind, day, sent]);

async function evening(day, night) {
  const sent = await sendAll(await subscribers('evening'), async (s) => {
    const { days, today } = await streakOf(s.profile_id, day);
    const streak = days >= 2 && !today ? ` One game makes your streak ${days + 1} days.` : '';
    return { title: 'Quiz night: double points', body: `Ranked matches count double until ${clock(night.end)}.${streak}`, url: '/', tag: 'quiz-night' };
  }, 1800);
  await done('evening', day, sent);
}
// Tells people when another county went past theirs since yesterday.
async function overtaken(day) {
  const board = await countyBoard(), was = (r) => r.rank + r.move;
  const news = new Map();
  for (const mine of board) {
    if (!(mine.move < 0)) continue;
    const by = board.filter((r) => r.points > mine.points && r.move > 0 && was(r) > was(mine)).at(-1);
    if (by) news.set(mine.id, { title: `${by.name} has passed ${mine.name}`, body: `${mine.name} is now number ${mine.rank} of 47. Play a match to win points back.`, url: '/leaderboards', tag: 'county' });
  }
  const subs = news.size ? (await subscribers('county')).filter((s) => news.has(s.county_id)) : [];
  await done('county', day, await sendAll(subs, async (s) => news.get(s.county_id), 4 * 3600));
}

export async function remind(now = Date.now()) {
  const eat = new Date(now + 3 * 3600000), day = eat.toISOString().slice(0, 10), minute = eat.getUTCHours() * 60 + eat.getUTCMinutes();
  const night = nightAt(await gameConfig(), now);
  if (night && now >= night.start - 5 * 60000 && now < Math.min(night.end - 10 * 60000, night.start + 20 * 60000) && await claim('evening', day)) await evening(day, night);
  if (minute >= 750 && minute < 810 && await claim('county', day)) await overtaken(day);
}
export function startReminders() {
  let busy = false;
  setInterval(async () => { if (busy) return; busy = true; await remind().catch((e) => console.error('reminders failed:', e.message)); busy = false; }, Number(process.env.REMIND_EVERY_MS || 60000)).unref();
}
