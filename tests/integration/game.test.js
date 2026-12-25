import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createECDH, createHmac, randomBytes } from 'node:crypto';
import { createServer as createSecure } from 'node:https';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createDatabase, startAuth, startServer, startPaystack, makePlayer, playMatch } from '../helpers/harness.js';

let db, auth, app, paystack;
beforeAll(async () => {
  const made = await createDatabase();
  db = made.db;
  // Quiz night has its own test. The rest expect ordinary points at any time of day.
  await db.query("update private.game_config set value = 'false' where key = 'quiz_night'");
  auth = await startAuth(db, 4101);
  paystack = await startPaystack(4102);
  app = await startServer({ port: 4100, databaseUrl: made.url, supabaseUrl: auth.base, env: { PAYSTACK_SECRET_KEY: 'sk_test_pretend', PAYSTACK_API_URL: paystack.url, RESEND_API_KEY: 'pretend', RESEND_API_URL: paystack.url, ADMIN_EMAILS: 'boss@example.com, second@example.com', PUSH_HOSTS: 'localhost:4103', REMIND_EVERY_MS: '1000', NODE_TLS_REJECT_UNAUTHORIZED: '0' } });
});
afterAll(async () => { await app?.stop(); auth?.close(); paystack?.close(); await db?.end(); });

const player = (name, countyId, o) => makePlayer(app, auth, { name, countyId, ...o });
// Logs in with the code from the email, the way a person would. The time in the address keeps each test under the hourly limit.
const mailed = (email) => /(\d{6}) is your/.exec(paystack.mail.filter((m) => m.to[0] === email).at(-1).subject)[1];
const hit = async (path, body, key, method = 'POST') => { const r = await fetch(`${app.url}/api/${path}`, { method, headers: { ...(key && { authorization: `Bearer ${key}` }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
const login = async (email) => { await hit('login/code', { email }); return (await hit('login', { email, code: mailed(email.toLowerCase()) })).data.key; };
const totals = async (p) => (await db.query('select * from player_statistics where profile_id = $1', [p.profileId])).rows[0];
const county = async (id) => (await db.query('select * from county_statistics where county_id = $1', [id])).rows[0];
// The main sitemap, then every group it points to.
const wholeMap = async () => { const main = await (await fetch(`${app.url}/sitemap.xml`)).text(); return (await Promise.all([...main.matchAll(/<loc>([^<]+)<\/loc>/g)].map(async (m) => (await fetch(m[1])).text()))).join('\n'); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const quizNight = async (startsIn, minutes = 60) => { const h = ((Date.now() + 3 * 3600000 + startsIn * 60000) % 86400000) / 3600000; for (const [k, v] of [['quiz_night', true], ['quiz_night_hour', h], ['quiz_night_minutes', minutes]]) await db.query('update private.game_config set value = $2 where key = $1', [k, JSON.stringify(v)]); await pause(21000); };

describe('ranked matches', () => {
  let a, b, result;
  it('matches two strangers, plays five questions and scores a win', async () => {
    a = await player('Alpha', 19);
    b = await player('Bravo', 47);
    [result] = await playMatch(db, [a, b], [(i) => (i < 4 ? 'right' : 'wrong'), (i) => (i < 2 ? 'right' : 'blank')], async () => { a.queue(); b.queue(); });
    const [pa, pb] = [result.players.find((p) => p.username === 'Alpha'), result.players.find((p) => p.username === 'Bravo')];
    expect(pa).toMatchObject({ outcome: 'win', correct: 4, incorrect: 1, score: 12, bonus: 3, total: 15, streak: 1, bestStreak: 1 });
    expect(pb).toMatchObject({ outcome: 'loss', correct: 2, incorrect: 0, unanswered: 3, score: 6, bonus: 0, total: 6, streak: 0 });
    expect(pa.trophies).toEqual(['trophy/math-bronze']);
    expect(pb.trophies).toEqual([]);
    expect(await totals(a)).toMatchObject({ points: 15, matches: 1, wins: 1 });
    expect(await totals(b)).toMatchObject({ points: 6, losses: 1 });
    expect(await county(19)).toMatchObject({ points: 15 });
    expect(await county(47)).toMatchObject({ points: 6 });
  }, 150000);

  it('gave both players the same questions at the same moment and hid the answers', () => {
    const qa = a.log.filter((m) => m.t === 'question'), qb = b.log.filter((m) => m.t === 'question');
    expect(qa).toHaveLength(5);
    expect(qa).toEqual(qb);
    qa.forEach((q) => { expect(q.options).toHaveLength(4); expect(Object.keys(q)).not.toContain('correct'); expect(JSON.stringify(q)).not.toMatch(/correct|explanation/i); });
    expect(a.log.find((m) => m.t === 'countdown').startAt).toBe(b.log.find((m) => m.t === 'countdown').startAt);
    // The reveal always comes after the question has closed.
    a.log.filter((m) => m.t === 'reveal').forEach((r) => expect(a.log.indexOf(r)).toBeGreaterThan(a.log.findIndex((m) => m.t === 'question' && m.index === r.index)));
  });

  it('never counts a match twice', async () => {
    await db.query('select private.finalize_match($1)', [result.matchId]);
    await db.query('select private.finalize_match($1)', [result.matchId]);
    expect(await totals(a)).toMatchObject({ points: 15, matches: 1 });
    expect((await db.query('select count(*)::int n from scoring_events where match_id = $1', [result.matchId])).rows[0].n).toBe(2);
  });

  it('gives one point each for a draw, resets streaks and ignores repeat answers', async () => {
    const dup = b.wait('question').then(async (m) => { for (let i = 0; i < 4; i++) b.send({ t: 'answer', index: m.index, choice: i }); });
    const [r] = await playMatch(db, [a, b], [() => 'wrong', () => 'blank'], async () => { a.queue(); b.queue(); });
    await dup;
    const answers = (await db.query('select profile_id, count(*)::int n from match_answers x join match_questions q on q.id = x.match_question_id where q.match_id = $1 group by 1', [r.matchId])).rows;
    expect(answers.map((x) => x.n)).toEqual([5, 5]);
    const mine = r.players.find((p) => p.username === 'Alpha');
    if (mine.outcome === 'draw') { expect(mine).toMatchObject({ bonus: 1, score: 0, streak: 0, bestStreak: 1 }); expect(await totals(a)).toMatchObject({ points: 16, draws: 1 }); }
    else expect(r.players.find((p) => p.username === 'Bravo').score).toBe(3); // the first of the four repeats happened to be right, and counted once
  }, 150000);

  it('gives level scores to the faster player', async () => {
    const [q, s] = await Promise.all([player('QuickOne', 21), player('SlowOne', 22)]);
    const [r] = await playMatch(db, [q, s], [() => 'right', () => 'right'], async () => {
      const send = s.send.bind(s); s.send = (m) => (m.t === 'answer' ? setTimeout(send, 700, m) : send(m));
      q.queue('science'); s.queue('science');
    });
    const by = (n) => r.players.find((p) => p.username === n);
    expect(by('QuickOne')).toMatchObject({ outcome: 'win', score: 15, bonus: 3 });
    expect(by('SlowOne')).toMatchObject({ outcome: 'loss', score: 15, bonus: 0 });
    [q, s].forEach((x) => x.ws.close());
  }, 150000);

  it('lets a player take their points back only through moderation', async () => {
    const before = await totals(a);
    await db.query('select private.void_match($1)', [result.matchId]);
    expect((await totals(a)).points).toBe(before.points - 15);
    expect((await county(19)).points).toBe(before.points - 15);
    expect((await db.query("select best from player_streaks where profile_id = $1 and scope = 'overall'", [a.profileId])).rows[0].best).toBe(0);
  });
});

describe('who can play whom', () => {
  it('matches real people at once whatever the quiz or county', async () => {
    const [p, other] = await Promise.all([player('SameOne', 1), player('OtherCat', 2)]);
    p.queue('science'); await p.wait('searching');
    const [m] = await Promise.all([p.wait('matched', undefined, 1500), (other.queue('geography', 'advanced'), other.wait('matched', undefined, 1500))]);
    expect([m.mode, m.category, m.difficulty]).toEqual(['ranked', 'science', 'standard']); // the quiz of whoever waited longer
    const [x, y] = await Promise.all([player('TwinOne', 3), player('TwinTwo', 3)]);
    x.queue('science'); await x.wait('searching');
    y.queue('science'); expect((await y.wait('matched', undefined, 1500)).mode).toBe('ranked');
    [p, other, x, y].forEach((c) => c.ws.close());
  });
  it('moves somebody off the computer the moment a real player arrives', async () => {
    const p = await player('Waiting', 4);
    p.queue('history');
    expect((await p.wait('matched', undefined, 12000)).mode).toBe('practice');
    await p.wait('question', undefined, 15000);
    const q = await player('Arrives', 6);
    q.queue('science');
    expect((await p.wait('real_found', undefined, 3000)).from).toBe('Arrives');
    const [a, b] = await Promise.all([p.wait('matched', (m) => m.mode === 'ranked', 3000), q.wait('matched', (m) => m.mode === 'ranked', 3000)]);
    expect([a.mode, b.category]).toEqual(['ranked', 'science']);
    [p, q].forEach((c) => c.ws.close());
  }, 60000);
  it('offers practice against a labelled computer when nobody is free, and saves nothing', async () => {
    const p = await player('Alone', 5);
    const before = (await db.query('select count(*)::int n from matches')).rows[0].n;
    p.queue('science');
    const m = await p.wait('matched', undefined, 12000);
    expect(m.mode).toBe('practice');
    expect(m.players[1]).toMatchObject({ bot: true, county: 'Computer player' });
    const r = await p.wait('result');
    expect(p.log.filter((x) => x.t === 'question').every((q) => !/correct|explanation/i.test(JSON.stringify(q)))).toBe(true);
    expect(r.players[0].unanswered).toBe(5);
    expect(r.players[1].correct + r.players[1].incorrect).toBe(5);
    expect(r.slug).toBeUndefined();
    expect((await db.query('select count(*)::int n from matches')).rows[0].n).toBe(before);
    expect(await totals(p)).toMatchObject({ points: 0, matches: 0 });
    p.ws.close();
  }, 150000);
  it('stops at the daily limit', async () => {
    await db.query("update private.game_config set value = '0' where key = 'daily_ranked_limit'");
    await pause(31000);
    const p = await player('Limited', 4);
    p.queue();
    expect((await p.wait('error')).code).toBe('limit');
    await db.query("update private.game_config set value = '50' where key = 'daily_ranked_limit'");
    await pause(31000);
    p.ws.close();
  }, 90000);
});

describe('lost connections', () => {
  it('lets a player come back and carry on', async () => {
    const [x, y] = await Promise.all([player('Dropper', 5), player('Stayer', 6)]);
    const both = [x, y];
    const play = playMatch(db, both, [() => 'right', () => 'wrong'], async () => { x.queue(); y.queue(); });
    await x.wait('reveal', (m) => m.index === 0);
    x.ws.close();
    await y.wait('opponent_away');
    await pause(1500);
    const back = y.wait('opponent_back');
    await x.connect();
    await back;
    const [r] = await play;
    expect(r.players.find((p) => p.username === 'Dropper').outcome).toBe('win');
    both.forEach((p) => p.ws.close());
  }, 150000);

  it('gives the win to the player who stayed, after 15 seconds', async () => {
    const [x, y] = await Promise.all([player('Leaver', 7), player('Winner', 8)]);
    const play = y.wait('result');
    [x, y].forEach((p, i) => p.wait('question', (m) => m.index === 0).then(async (m) => { const { rows: [q] } = await db.query('select correct_index from match_questions where id = $1', [m.id]); p.send({ t: 'answer', index: 0, choice: q.correct_index }); }));
    x.queue(); y.queue();
    await x.wait('reveal');
    const left = Date.now();
    x.ws.close();
    const r = await play;
    expect(Date.now() - left).toBeGreaterThan(14500);
    expect(r.players.find((p) => p.username === 'Winner')).toMatchObject({ outcome: 'win', bonus: 3 });
    expect(r.players.find((p) => p.username === 'Leaver')).toMatchObject({ score: 3, bonus: 0, abandoned: true });
    y.ws.close();
  }, 90000);

  it('cancels a match nobody properly started', async () => {
    const [x, y] = await Promise.all([player('Early', 9), player('Early2', 10)]);
    x.queue(); y.queue();
    await y.wait('countdown');
    x.send({ t: 'quit' });
    await y.wait('cancelled');
    expect((await totals(y)).points).toBe(0);
    [x, y].forEach((p) => p.ws.close());
  });
});

describe('friends and rematches', () => {
  it('plays a private match and a rematch without touching the leaderboards', async () => {
    const [x, y] = await Promise.all([player('Friend1', 11), player('Friend2', 11)]);
    const { data } = await x.call('challenge', { method: 'POST', body: { category: 'geography', difficulty: 'standard' } });
    const [r] = await playMatch(db, [x, y], [() => 'right', () => 'wrong'], async () => { y.send({ t: 'room', code: data.code }); const knock = await x.wait('friend_here'); expect(knock.from).toBe('Friend2'); x.send({ t: 'accept_friend', code: data.code }); });
    expect(r.mode).toBe('friend');
    const [r2] = await playMatch(db, [x, y], [() => 'wrong', () => 'right'], async () => { x.send({ t: 'rematch' }); await y.wait('rematch_asked'); y.send({ t: 'rematch' }); });
    expect(r2.mode).toBe('rematch');
    expect(await totals(x)).toMatchObject({ points: 0, matches: 0 });
    expect((await county(11)).points).toBe(0);
    [x, y].forEach((p) => p.ws.close());
  }, 200000);
});

describe('the daily quiz', () => {
  it('gives everyone the same five questions once, marks them on the server and keeps a streak', async () => {
    const { runOf } = await import('../../shared/streak.js');
    expect(runOf(['2026-12-24', '2026-12-23', '2026-12-21', '2026-12-20'], '2026-12-24')).toEqual({ days: 4, today: true }); // one day off is forgiven
    expect(runOf(['2026-12-24', '2026-12-22', '2026-12-20'], '2026-12-24').days).toBe(2); // two in a week are not
    expect(runOf(['2026-12-23'], '2026-12-24')).toEqual({ days: 1, today: false });
    expect(runOf(['2026-12-20'], '2026-12-24').days).toBe(0);
    const [p, q] = await Promise.all([player('DailyOne', 31), player('DailyTwo', 32)]), post = (who, path, body = {}) => who.call(path, { method: 'POST', body });
    const texts = [];
    for (let i = 0; i < 5; i++) {
      const { data: a } = await post(p, 'daily/next'), again = (await post(p, 'daily/next')).data, { data: b } = await post(q, 'daily/next');
      expect(JSON.stringify(a)).not.toMatch(/correctIndex|explanation/);
      expect([again.index, again.text, b.text]).toEqual([i, a.text, a.text]);
      expect(again.left).toBeLessThanOrEqual(a.left);
      texts.push(a.text);
      const right = (await db.query('select questions from private.daily_quizzes')).rows[0].questions[i].correctIndex;
      const { data: r } = await post(p, 'daily/answer', { index: i, choice: right });
      expect(r).toMatchObject({ correct: right, mark: 'g', score: (i + 1) * 3, done: i === 4 });
      expect((await post(p, 'daily/answer', { index: i, choice: right })).status).toBe(409);
      await post(q, 'daily/answer', { index: i, choice: i ? (right + 1) % 4 : null });
    }
    expect(new Set(texts).size).toBe(5);
    expect((await post(p, 'daily/next')).data).toEqual({ done: true });
    const { data: d } = await p.call('daily');
    expect(d).toMatchObject({ state: 'done', players: 2, mine: { marks: 'ggggg', score: 15, rank: 1 }, streak: { days: 1, today: true } });
    expect((await q.call('daily')).data.mine).toMatchObject({ marks: '-rrrr', score: 0, rank: 2 });
    expect(await totals(p)).toMatchObject({ points: 0 });
    expect((await fetch(`${app.url}/api/leaderboard/fame`)).status).toBe(200);
    [p, q].forEach((x) => x.ws.close());
  });
});

describe('security', () => {
  it('gives guests a name and character, and refuses names that are taken or reserved', async () => {
    const id = await auth.newUser(), as = await auth.sign(id);
    const send = (path, method, body) => fetch(`${app.url}/api/${path}`, { method, headers: { authorization: `Bearer ${as}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const made = await (await send('profile', 'POST', { countyId: 12 })).json();
    expect(made.username).toMatch(/^[A-Z][a-z]+\d{4,5}$/);
    const { validLook } = await import('../../shared/wardrobe.js');
    expect(validLook((await (await fetch(`${app.url}/api/player/${made.username}`)).json()).avatar)).toBe(true);
    const famous = await player('Famous', 13);
    for (const [username, status] of [['famous', 409], ['admin', 400], ['a', 400], ['<b>x</b>', 400], ['Mpya.254', 200]]) expect((await send('me', 'PATCH', { username })).status, username).toBe(status);
    expect((await fetch(`${app.url}/api/player/Mpya.254`)).status).toBe(200);
    famous.ws.close();
  });
  it('shows social links, one per platform, and allows only one verified owner', async () => {
    const [one, two] = await Promise.all([player('Social1', 12), player('Social2', 13)]);
    for (const p of [one, two]) for (const url of ['https://instagram.com/nyota.ke', 'https://youtube.com/@nyotatv']) expect((await p.call('me/social', { method: 'PUT', body: { url } })).status).toBe(200);
    expect((await one.call('me/social', { method: 'PUT', body: { url: 'https://evil.example/me' } })).status).toBe(400);
    expect((await one.call('me/social', { method: 'PUT', body: { url: 'https://instagram.com/other' } })).status).toBe(200);
    expect((await one.call('player/Social1')).data.social.map((x) => x.url).sort()).toEqual(['https://www.instagram.com/other/', 'https://www.youtube.com/@nyotatv']);
    await db.query("update social_accounts set is_verified = true where platform = 'youtube' and profile_id = $1", [one.profileId]);
    await expect(db.query("update social_accounts set is_verified = true where platform = 'youtube' and profile_id = $1", [two.profileId])).rejects.toThrow(/social_accounts_verified_key/);
    expect((await one.call('me/social/instagram', { method: 'DELETE' })).status).toBe(200);
    await one.call('me', { method: 'PATCH', body: { showSocial: false } });
    expect((await one.call('player/Social1')).data.social).toEqual([]);
    [one, two].forEach((p) => p.ws.close());
  });
  it('shows a website only after Paystack confirms Ksh 149', async () => {
    const p = await player('Duka', 14), body = { website: 'www.duka.co.ke' };
    expect((await p.call('website/pay', { method: 'POST', body })).status).toBe(403); // guests register first
    const as = await auth.sign(p.userId, { is_anonymous: false, email: 'duka@example.com' });
    const post = (path, b) => p.call(path, { method: 'POST', body: b, as });
    expect((await p.call('me', { method: 'PATCH', body, as })).status).toBe(403);
    for (const bad of ['javascript:alert(1)', 'http://127.0.0.1', 'https://a:b@x.com', 'nothing']) expect((await post('website/pay', { website: bad })).status, bad).toBe(400);
    const start = async () => { const r = await post('website/pay', body); expect(r.status).toBe(200); return r.data.url.split('/').pop(); };
    const site = async () => (await p.call('player/Duka')).data.website;
    const ref = await start();
    expect(paystack.orders.get(ref)).toMatchObject({ amount: 14900, currency: 'KES', email: 'duka@example.com' });
    expect((await post('website/confirm', { reference: ref })).data.status).toBe('pending');
    Object.assign(paystack.orders.get(ref), { status: 'success', amount: 100 }); // paid too little
    expect((await post('website/confirm', { reference: ref })).data.status).toBe('failed');
    expect(await site()).toBe(null);
    const other = await player('Mwizi', 15);
    expect((await other.call('website/confirm', { method: 'POST', body: { reference: ref } })).status).toBe(404);
    // The webhook: a wrong signature does nothing, the right one settles the order once.
    const ref2 = await start();
    paystack.orders.get(ref2).status = 'success';
    const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref2 } });
    const hook = (sig) => fetch(`${app.url}/api/paystack/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': sig }, body: raw });
    expect((await hook('00')).status).toBe(401);
    expect(await site()).toBe(null);
    const good = createHmac('sha512', 'sk_test_pretend').update(raw).digest('hex');
    expect((await hook(good)).status).toBe(200);
    expect((await hook(good)).status).toBe(200);
    expect(await site()).toBe('https://www.duka.co.ke');
    expect((await db.query("select count(*)::int n from payments where status = 'paid'")).rows[0].n).toBe(1);
    await pause(200);
    expect(paystack.mail.filter((x) => x.to[0] === 'duka@example.com' && /website/.test(x.subject))).toHaveLength(1);
    expect((await post('website/pay', body)).status).toBe(409);
    expect((await p.call('me', { method: 'PATCH', body: { website: 'duka-mpya.co.ke' }, as })).status).toBe(200);
    expect(await site()).toBe('https://duka-mpya.co.ke');
    [p, other].forEach((x) => x.ws.close());
  });
  it('takes donations from anyone and thanks them once', async () => {
    const send = async (path, body) => { const r = await fetch(`${app.url}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
    for (const bad of [{ amount: 5, email: 'a@b.co' }, { amount: 99.5, email: 'a@b.co' }, { amount: 1e7, email: 'a@b.co' }, { amount: 200, email: 'nope' }, { amount: 'x', email: 'a@b.co' }]) expect((await send('donate', bad)).status, JSON.stringify(bad)).toBe(400);
    const { data } = await send('donate', { amount: 500, email: 'rafiki@example.com' }), ref = data.url.split('/').pop();
    expect(ref).toMatch(/^cd-/);
    expect(paystack.orders.get(ref)).toMatchObject({ amount: 50000, currency: 'KES' });
    expect((await send('donate/confirm', { reference: ref })).data.status).toBe('pending');
    paystack.orders.get(ref).status = 'success';
    const both = await Promise.all([send('donate/confirm', { reference: ref }), send('donate/confirm', { reference: ref })]);
    expect(both.map((x) => x.data)).toEqual([{ status: 'paid', amount: 500 }, { status: 'paid', amount: 500 }]);
    await pause(200);
    const mail = paystack.mail.filter((x) => x.to[0] === 'rafiki@example.com');
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({ from: 'County Battle <notifications@countybattle.co.ke>', subject: 'Asante for your donation' });
    expect((await send('donate/confirm', { reference: `cd-${'0'.repeat(24)}` })).status).toBe(404);
  });
  it('sends one welcome email when a guest registers', async () => {
    const p = await player('Karibu', 20), as = await auth.sign(p.userId, { is_anonymous: false, email: 'karibu@example.com' });
    await p.call('me'); await Promise.all([p.call('me', { as }), p.call('me', { as })]); await pause(200);
    expect(paystack.mail.filter((x) => x.to[0] === 'karibu@example.com').map((x) => x.subject)).toEqual(['Karibu, Karibu']);
    p.ws.close();
  });
  it('lets guests play with their own key, then keeps their profile when they log in with an email', async () => {
    const key = `g.${randomBytes(32).toString('base64url')}`, call = async (path, as, method = 'GET', body) => { const r = await fetch(`${app.url}/api/${path}`, { method, headers: { ...(as && { authorization: `Bearer ${as}` }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
    expect((await call('me', key)).data.profile).toBe(null);
    const { data: made } = await call('profile', key, 'POST', { countyId: 9, banner: 'lake' });
    expect((await call('me', key)).data).toMatchObject({ anonymous: true, email: null, profile: { username: made.username, banner: 'lake' } });
    expect((await call('me', `g.${randomBytes(32).toString('base64url')}`)).data.profile).toBe(null);
    expect((await call('me', 'g.short')).status).toBe(401);
    expect((await db.query('select key_hash from private.guest_keys where profile_id = $1', [made.id])).rows[0].key_hash).not.toContain(key.slice(2));
    await call('me/claim', key, 'POST', { email: 'Mgeni@Example.com' });
    // Somebody else's email does not open it, and neither does a Supabase token that names the right one.
    expect((await call('me', await login('other@example.com'))).data.profile).toBe(null);
    expect((await call('me', await auth.sign(await auth.newUser(), { is_anonymous: false, email: 'mgeni@example.com' }))).data.profile).toBe(null);
    const mine = await login('Mgeni@Example.com');
    expect((await call('me', mine)).data).toMatchObject({ anonymous: false, email: 'mgeni@example.com', profile: { username: made.username, banner: 'lake' } });
    expect((await call('me', key)).data.profile).toBe(null); // the guest key stops working
    // A second phone gets the same profile, and logging out ends only that one.
    const second = await login('mgeni@example.com');
    await call('logout', second, 'POST', {});
    expect((await call('me', second)).status).toBe(401);
    expect((await call('me', mine)).data.profile.username).toBe(made.username);
    // An old request is not honoured.
    const { data: late } = await call('profile', key, 'POST', { countyId: 9 });
    await call('me/claim', key, 'POST', { email: 'late@example.com' });
    await db.query("update private.email_claims set expires_at = now() - interval '1 minute' where profile_id = $1", [late.id]);
    expect((await call('me', await login('late@example.com'))).data.profile).toBe(null);
  });
  it('makes login codes hard to guess', async () => {
    const email = 'siri@example.com';
    expect((await hit('login/code', { email: 'not an email' })).status).toBe(400);
    await hit('login/code', { email });
    const code = mailed(email), wrong = code === '111111' ? '222222' : '111111';
    expect(JSON.stringify((await db.query('select * from private.login_codes where email = $1', [email])).rows)).not.toContain(code);
    for (let i = 0; i < 5; i++) expect((await hit('login', { email, code: wrong })).status).toBe(403);
    expect((await hit('login', { email, code })).status).toBe(403); // five wrong tries use the code up
    await hit('login/code', { email });
    const next = mailed(email);
    await db.query("update private.login_codes set expires_at = now() - interval '1 second' where email = $1", [email]);
    expect((await hit('login', { email, code: next })).status).toBe(403);
    await hit('login/code', { email });
    const last = mailed(email);
    expect((await hit('login', { email, code: last })).data.key).toMatch(/^a\./);
    expect((await hit('login', { email, code: last })).status).toBe(403); // each code works once
    for (let i = 0; i < 3; i++) await hit('login/code', { email });
    expect((await hit('login/code', { email })).status).toBe(429);
    expect(paystack.mail.at(-1)).toMatchObject({ reply_to: 'notifications@countybattle.co.ke' });
  });
  it('opens the admin dashboard only to the emails in ADMIN_EMAILS, and links to it nowhere', async () => {
    expect((await hit('admin/overview', null, await login('boss@example.com'), 'GET')).status).toBe(200);
    expect((await hit('admin/overview', null, await login('nosy@example.com'), 'GET')).status).toBe(404);
    // The admin page says so, and sends no code, when the email is not an admin's.
    const sent = paystack.mail.length, no = await hit('login/code', { email: 'nosy@example.com', admin: true });
    expect([no.status, no.data.error, paystack.mail.length]).toEqual([403, expect.stringContaining('You are not an admin'), sent]);
    expect((await hit('login/code', { email: 'Second@example.com', admin: true })).status).toBe(200);
    // A Supabase account that claims an admin's email is not enough.
    expect((await hit('admin/overview', null, await auth.sign(await auth.newUser(), { is_anonymous: false, email: 'boss@example.com' }), 'GET')).status).toBe(404);
    for (const p of ['/', '/how-to-play', '/robots.txt', '/llms.txt']) expect(await (await fetch(app.url + p)).text(), p).not.toContain('/admin');
  });
  it('keeps a private list of friends', async () => {
    const [x, y] = await Promise.all([player('FriendOne', 13), player('FriendTwo', 14)]);
    expect((await x.call('friends/friendtwo', { method: 'PUT' })).data.username).toBe('FriendTwo');
    await x.call('friends/FriendTwo', { method: 'PUT' });
    expect((await x.call('friends/FriendOne', { method: 'PUT' })).status).toBe(400);
    expect((await x.call('friends/nobody.at.all', { method: 'PUT' })).status).toBe(404);
    expect((await x.call('friends', { as: null })).status).toBe(401);
    expect((await x.call('friends')).data).toMatchObject([{ username: 'FriendTwo', points: 0, online: true }]);
    expect((await y.call('friends')).data).toEqual([]);
    expect(JSON.stringify((await y.call('player/FriendTwo')).data)).not.toMatch(/follower/i);
    await x.call('friends/FriendTwo', { method: 'DELETE' });
    expect((await x.call('friends')).data).toEqual([]);
    [x, y].forEach((p) => p.ws.close());
  });
  it('refuses forged tokens, other websites and visitors', async () => {
    const forged = 'eyJhbGciOiJub25lIn0.' + Buffer.from('{"sub":"x"}').toString('base64url') + '.';
    const r = await fetch(`${app.url}/api/me`, { headers: { authorization: `Bearer ${forged}` } });
    expect(r.status).toBe(401);
    const p = await player('Origin', 14);
    p.ws.close();
    await expect(p.connect({ origin: 'https://evil.example' })).rejects.toThrow(/403/);
    expect((await p.call('admin/overview')).status).toBe(404);
    expect((await p.call('admin/questions/export')).status).toBe(404);
  });
  it('shows a match review only to the people who played it', async () => {
    const id = (await db.query("select id from matches where status = 'completed' limit 1")).rows[0].id;
    const p = await player('Nosy', 15);
    expect((await p.call(`match/${id}/review`)).status).toBe(404);
    p.ws.close();
  });
  it('survives injection attempts', async () => {
    const q = encodeURIComponent("'; drop table profiles; --");
    expect((await fetch(`${app.url}/api/leaderboard/players?q=${q}&sort=${q}`)).status).toBe(200);
    expect((await fetch(`${app.url}/api/leaderboard/players?scope=${q}`)).status).toBe(400);
    expect((await fetch(`${app.url}/u/%3Cscript%3E`)).status).toBe(404);
  });
  it('gives browsers no direct access to private tables', async () => {
    const c = await db.connect();
    const denied = async (role, sql) => { await c.query('begin'); try { await c.query(`set local role ${role}`); await expect(c.query(sql)).rejects.toThrow(/permission denied/); } finally { await c.query('rollback'); } };
    for (const role of ['anon', 'authenticated']) {
      for (const t of ['questions', 'match_questions', 'match_answers', 'matches', 'scoring_events', 'active_sessions', 'player_reports', 'admin_audit_logs', 'private.question_answers', 'private.admins']) await denied(role, `select * from ${t}`);
      await denied(role, 'update county_statistics set points = 999');
      await denied(role, "select private.finalize_match(gen_random_uuid())");
    }
    await c.query('begin');
    await c.query('set local role authenticated');
    await c.query("select set_config('request.jwt.claim.sub', (select gen_random_uuid()::text), true)");
    expect((await c.query('select * from profiles')).rows).toHaveLength(0);
    await c.query('rollback');
    c.release();
  });
});

describe('profile looks', () => {
  it('lets players dress their character and pick a badge, but only trophies they have earned', async () => {
    const p = await player('Dresser', 16);
    const patch = (body) => p.call('me', { method: 'PATCH', body });
    expect((await patch({ avatar: '10905010100b', role: 'content-creator' })).status).toBe(200);
    expect((await patch({ avatar: '../../etc/passwd' })).status).toBe(400);
    expect((await patch({ avatar: 'lion' })).status).toBe(400);
    expect((await patch({ avatar: 'z0905010100b' })).status).toBe(400);
    expect((await patch({ role: 'admin' })).status).toBe(400);
    expect((await patch({ showcase: ['trophy/overall-bronze'] })).status).toBe(403);
    await db.query('update player_statistics set points = 120, matches = 10 where profile_id = $1', [p.profileId]);
    expect((await patch({ showcase: ['trophy/overall-bronze', 'trophy/overall-silver'] })).status).toBe(200);
    expect((await patch({ showcase: ['trophy/overall-gold'] })).status).toBe(403);
    const seen = (await p.call('player/Dresser')).data;
    expect(seen).toMatchObject({ avatar: '10905010100b', role: 'content-creator', showcase: ['trophy/overall-bronze', 'trophy/overall-silver'] });
    await db.query('update player_statistics set points = 40 where profile_id = $1', [p.profileId]);
    expect((await p.call('player/Dresser')).data.showcase).toEqual(['trophy/overall-bronze']);
    p.ws.close();
  });
  it('has a picture for everything a player can pick', async () => {
    const { ROLES, TIERS } = await import('../../shared/showcase.js');
    const { CATEGORIES } = await import('../../shared/game.js');
    const medals = (await db.query('select id from achievements')).rows.map((r) => `medal/${r.id}`);
    const all = [...Object.keys(ROLES).map((r) => `role/${r}`), ...['overall', ...CATEGORIES.map((c) => c.id)].flatMap((s) => TIERS.map((t) => `trophy/${s}-${t}`)), ...medals];
    for (const a of all) expect((await fetch(`${app.url}/art/${a}.webp`)).status, a).toBe(200);
  });
  it('has a layer and thumbnail for every piece in the wardrobe, and dresses characters on the server', async () => {
    const { ITEMS, SLOTS, CHARACTERS, encode, layers, decode } = await import('../../shared/wardrobe.js');
    const base = decode(CHARACTERS.him[3][1]);
    for (const slot of SLOTS) for (const [id] of ITEMS[slot]) {
      if (['none', 'bald', 'barefoot'].includes(id)) continue;
      expect((await fetch(`${app.url}/wear/thumb/${slot}/${id}.webp`)).status, `${slot}/${id}`).toBe(200);
      for (const x of layers(encode({ ...base, [slot]: id }))) expect((await fetch(`${app.url}/wear/${x}.webp`)).status, x).toBe(200);
    }
    for (const [, code] of [...CHARACTERS.him, ...CHARACTERS.her]) for (const end of ['', '-face']) {
      const r = await fetch(`${app.url}/avatar/${code}${end}.webp`);
      expect([r.status, r.headers.get('content-type')]).toEqual([200, 'image/webp']);
    }
    expect((await fetch(`${app.url}/avatar/zzzzzzzzzzzz.webp`)).status).toBe(404);
  });
});

describe('admin and accounts', () => {
  it('lets an admin import, export and moderate, and logs it', async () => {
    const uid = await auth.newUser();
    await db.query('insert into private.admins values ($1)', [uid]);
    const token = await auth.sign(uid, { is_anonymous: false, email: 'admin@example.com' });
    const call = async (path, body, method = body ? 'POST' : 'GET') => { const r = await fetch(`${app.url}/api/admin/${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, text: await r.text() }; };
    const csv = 'category,difficulty,text,answer,wrong1,wrong2,wrong3,explanation\nscience,easy,"What, exactly, is ""ice""?",Frozen water,Steam,Sand,Glass,Water freezes at 0\n';
    expect(JSON.parse((await call('questions/import', { format: 'csv', data: csv })).text)).toEqual({ added: 1, skipped: 0 });
    expect(JSON.parse((await call('questions/import', { format: 'csv', data: csv })).text)).toEqual({ added: 0, skipped: 1 });
    expect((await call('questions/import', { format: 'csv', data: 'category,difficulty,text,answer,wrong1,wrong2,wrong3\nscience,easy,Duplicate answers,A,A,B,C' })).status).toBe(400);
    expect((await call('questions/export?format=csv')).text).toContain('"What, exactly, is ""ice""?"');
    for (const v of ['overview', 'questions?q=ice', 'questions/generated?category=math', 'players', 'matches?show=all', 'reports', 'settings', 'audit']) expect((await call(v)).status, v).toBe(200);
    const target = (await db.query("select id from profiles where username = 'Nosy'")).rows[0].id;
    expect((await call(`players/${target}/status`, { status: 'suspended', reason: 'Testing' })).status).toBe(200);
    expect((await db.query('select count(*)::int n from admin_audit_logs')).rows[0].n).toBeGreaterThan(2);
    // An anonymous session is never an admin, even for a listed user.
    const anon = await auth.sign(uid);
    expect((await fetch(`${app.url}/api/admin/overview`, { headers: { authorization: `Bearer ${anon}` } })).status).toBe(404);
  });
  it('blocks a quick county change after a ranked match', async () => {
    const id = (await db.query("select auth_user_id from profiles where username = 'Winner'")).rows[0].auth_user_id;
    const r = await fetch(`${app.url}/api/me`, { method: 'PATCH', headers: { authorization: `Bearer ${await auth.sign(id)}`, 'content-type': 'application/json' }, body: '{"countyId":20}' });
    expect(r.status).toBe(403);
  });
  it('deletes an account but keeps the county total', async () => {
    const { auth_user_id: id } = (await db.query("select auth_user_id from profiles where username = 'Winner'")).rows[0];
    const before = (await county(8)).points;
    const r = await fetch(`${app.url}/api/me`, { method: 'DELETE', headers: { authorization: `Bearer ${await auth.sign(id)}` } });
    expect(r.status).toBe(200);
    expect((await db.query('select 1 from profiles where auth_user_id = $1', [id])).rowCount).toBe(0);
    expect((await fetch(`${app.url}/api/player/Winner`)).status).toBe(404);
    expect((await county(8)).points).toBe(before);
  });
});

describe('pages for search engines and shared links', () => {
  it('serves titles, previews, a sitemap and a picture', async () => {
    const home = await (await fetch(app.url)).text();
    expect(home).toContain("County Battle — Kenya&#39;s Smartest County Quiz Game");
    expect(home).not.toContain('postgres');
    const { slug } = (await db.query("select s.slug from shareable_results s join matches m on m.id = s.match_id join profiles p on p.id = s.profile_id where m.status = 'completed' and p.status = 'active' limit 1")).rows[0];
    const page = await (await fetch(`${app.url}/r/${slug}`)).text();
    expect(page).toContain(`og:image" content="${app.url}/og/${slug}.png`);
    const png = await fetch(`${app.url}/og/${slug}.png`);
    expect(png.headers.get('content-type')).toBe('image/png');
    expect((await png.arrayBuffer()).byteLength).toBeGreaterThan(10000);
    const map = await wholeMap();
    expect(map).not.toMatch(/\/(u|county|r)\//); // website pages only
    expect((await fetch(`${app.url}/nope`)).status).toBe(404);
  });

  it('is ready for Google: every listed page opens, can be indexed and describes itself', async () => {
    const map = await wholeMap(), listed = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(new Set(listed).size).toBe(listed.length);
    expect(map).toMatch(/<lastmod>\d{4}-\d\d-\d\dT/);
    const titles = new Set(), about = new Set();
    for (const u of listed) {
      const r = await fetch(u, { redirect: 'manual' }), page = await r.text();
      expect(r.status, u).toBe(200);
      expect(page, u).not.toContain('content="noindex"');
      expect(page, u).toContain(`<link rel="canonical" href="${u}">`);
      expect(page.match(/<h1[ >]/g), u).toHaveLength(1);
      expect(page, u).not.toContain('role="status">Loading');
      const blocks = [...page.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
      expect(blocks, u).toHaveLength(1);
      const kinds = blocks[0]['@graph'].flatMap((x) => x['@type']);
      expect(kinds, u).toEqual(expect.arrayContaining(['Organization', 'WebSite', ...(u === `${app.url}/` ? ['VideoGame'] : ['BreadcrumbList'])]));
      titles.add(/<title>(.*?)<\/title>/.exec(page)[1]); about.add(/name="description" content="(.*?)"/.exec(page)[1]);
    }
    expect(titles.size).toBe(listed.length);
    expect(about.size).toBe(listed.length);
    const rules = await (await fetch(`${app.url}/robots.txt`)).text();
    expect(rules).toContain(`Sitemap: ${app.url}/sitemap.xml`);
    expect(rules).not.toContain('Disallow');
    const guide = await fetch(`${app.url}/llms.txt`), md = await guide.text();
    expect(guide.headers.get('content-type')).toContain('text/plain');
    expect(md).toMatch(/^# County Battle\n\n> /);
    for (const [, u] of md.matchAll(/\]\((http[^)]+)\)/g)) if (!u.endsWith('.xml')) expect(listed, u).toContain(u);
  });

  it('keeps private pages out of search and sends odd addresses to the real one', async () => {
    const { slug } = (await db.query('select slug from shareable_results limit 1')).rows[0];
    for (const p of ['/me', '/play', '/join', '/admin', '/c/abc', `/r/${slug}`, '/county/nyeri', '/nope']) expect(await (await fetch(app.url + p)).text(), p).toContain('<meta name="robots" content="noindex">');
    expect((await fetch(`${app.url}/api/home`)).headers.get('x-robots-tag')).toBe('noindex');
    for (const [from, to] of [['/llm.txt', '/llms.txt'], ['/leaderboards/?period=week', '/leaderboards?period=week'], ['/index.html', '/']]) {
      const r = await fetch(app.url + from, { redirect: 'manual' });
      expect([r.status, r.headers.get('location')]).toEqual([301, to]);
    }
  });
});

describe('quiz night and reminders', () => {
  it('counts ranked matches double inside the hour, and only once', async () => {
    await quizNight(-10);
    const [a, b] = await Promise.all([player('NightOwl', 11), player('NightBat', 12)]);
    const night = await a.wait('night', undefined, 100).catch(() => a.log.find((m) => m.t === 'night'));
    expect(night.night.start).toBeLessThan(Date.now()); expect(night.night.end).toBeGreaterThan(Date.now());
    const [r] = await playMatch(db, [a, b], [() => 'right', (i) => (i < 1 ? 'right' : 'wrong')], async () => { a.queue(); b.queue(); });
    const [pa, pb] = ['NightOwl', 'NightBat'].map((n) => r.players.find((p) => p.username === n));
    expect(r.double).toBe(true);
    expect([pa.score, pa.bonus, pa.total, pb.total]).toEqual([15, 3, 36, 6]);
    expect([(await totals(a)).points, (await totals(b)).points]).toEqual([36, 6]);
    expect((await county(11)).points).toBe(36);
    await db.query("update private.game_config set value = 'false' where key = 'quiz_night'");
    [a, b].forEach((p) => p.ws.close());
  }, 150000);

  it('sends the evening reminder once, to people who asked, and forgets browsers that are gone', async () => {
    execSync('openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/push.key -out /tmp/push.crt -days 2 -subj /CN=localhost 2>/dev/null');
    const got = [];
    const service = createSecure({ key: readFileSync('/tmp/push.key'), cert: readFileSync('/tmp/push.crt') }, (req, res) => { got.push([req.url, req.headers.authorization]); req.resume(); res.writeHead(req.url === '/gone' ? 410 : 201).end(); });
    await new Promise((r) => service.listen(4103, r));
    const keys = () => { const e = createECDH('prime256v1'); e.generateKeys(); return { p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') }; };
    const [p, q, off] = await Promise.all([player('Reminded', 13), player('GoneAway', 14), player('NoThanks', 15)]);
    const put = (who, path, more) => who.call('me/push', { method: 'PUT', body: { endpoint: `https://localhost:4103/${path}`, keys: keys(), ...more } });
    expect((await put(p, 'reminded')).status).toBe(200);
    expect((await put(q, 'gone')).status).toBe(200);
    expect((await put(off, 'silent', { evening: false })).status).toBe(200);
    // Our server must never be sent to an address that is not a push service.
    for (const endpoint of ['https://example.com/x', 'http://fcm.googleapis.com/x', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com.evil.com/x', 'https://fcm.googleapis.com:8443/x']) expect((await p.call('me/push', { method: 'PUT', body: { endpoint, keys: keys() } })).status).toBe(400);
    await db.query('delete from private.push_log'); // the test before this one used up today's
    await quizNight(4);
    await pause(6000);
    expect(got.map(([url]) => url).sort()).toEqual(['/gone', '/reminded']);
    expect(got[0][1]).toMatch(/^vapid t=/);
    const left = async () => (await db.query('select endpoint from private.push_subscriptions order by endpoint')).rows.map((r) => r.endpoint.split('/').pop());
    expect(await left()).toEqual(['reminded', 'silent']);
    // Nobody else can remove it, but its owner can.
    await q.call('me/push', { method: 'DELETE', body: { endpoint: 'https://localhost:4103/reminded' } });
    expect(await left()).toContain('reminded');
    await p.call('me/push', { method: 'DELETE', body: { endpoint: 'https://localhost:4103/reminded' } });
    expect(await left()).toEqual(['silent']);
    await db.query("update private.game_config set value = 'false' where key = 'quiz_night'");
    service.close(); [p, q, off].forEach((x) => x.ws.close());
  }, 120000);
});
