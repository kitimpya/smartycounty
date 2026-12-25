import { db, one, many, tx, gameConfig } from '../db.js';
import { profileFor, claimGuest, newCode, useCode, endSession, isAdmin, isAdminEmail, checkHuman, allow } from '../auth.js';
import { json, fail, readJson } from './kit.js';
import { countyBoard, playerBoard, streakBoard, hallOfFame, home, publicProfile, findPlayer, profileDetails, history, statsFor, clearBoards } from '../rankings.js';
import { dailyFor, nextQuestion, answerQuestion } from '../daily.js';
import { publicKey, validSubscription } from '../push.js';
import { createShare, getShare, SHARE_KINDS } from '../share.js';
import { createChallenge } from '../game/lobby.js';
import { byPlayer } from '../game/match.js';
import { players } from '../game/hub.js';
import { BANNERS } from '../../shared/banners.js';
import { ROLES, SHOWCASE_MAX } from '../../shared/showcase.js';
import { randomCharacter, validLook } from '../../shared/wardrobe.js';
import { parseSocialUrl, parseWebsite, PLATFORM_NAMES } from '../../shared/social.js';
import { guestName } from '../../shared/names.js';
import { config } from '../config.js';
import { loginCode, welcome } from '../email.js';
import { countyById, countyBySlug } from '../../shared/counties.js';
import { CATEGORIES, categoryById, DIFFICULTIES, PERIODS, REPORT_PLAYER_REASONS, REPORT_QUESTION_REASONS } from '../../shared/game.js';

const RESERVED = /^(admin|administrator|moderator|mod|county.?battle|support|official|system|staff|deleted.*)$/i;
const RUDE = /(fuck|cunt|nigg|faggot|rape|porn|malaya|matako|kuma(mako)?$)/i;
const nameOf = (v) => {
  const name = String(v ?? '').trim();
  if (!/^[A-Za-z0-9._-]{3,20}$/.test(name) || !/[A-Za-z0-9]/.test(name)) fail(400, 'Use 3 to 20 letters or numbers. Dots, dashes and underscores are fine too.');
  if (RESERVED.test(name) || RUDE.test(name)) fail(400, 'Please choose a different username.');
  return name;
};
const scopeOf = (v) => (v == null || v === 'overall' ? 'overall' : categoryById(v) ? v : fail(400, 'Unknown category.'));
const periodOf = (v) => (v == null ? 'all' : PERIODS.includes(v) ? v : fail(400, 'Unknown period.'));
const pageOf = (v) => Math.min(400, Math.max(1, Number.parseInt(v, 10) || 1));
const uuid = (v) => (/^[0-9a-f-]{36}$/i.test(v ?? '') ? v : fail(400, 'Unknown item.'));
const words = (v, max) => String(v ?? '').trim().slice(0, max);
const MAX_FRIENDS = 200;
const PUBLIC = 'public, max-age=0, s-maxage=5'; // a CDN may hold it for 5 seconds, browsers always ask

const me = async (ctx) => (ctx.user && await profileFor(ctx.user)) || fail(401, 'Create a profile first.');
const active = async (ctx) => { const p = await me(ctx); return p.status === 'active' ? p : fail(403, 'Your account is suspended.'); };

export // Points by day and by month, in Kenyan time, for the dashboard chart.
async function activityOf(id) {
  const sums = "coalesce(sum(e.points), 0)::int as points, count(e.id)::int as matches, (count(*) filter (where e.outcome = 'win'))::int as wins";
  const [days, months] = await Promise.all([
    many(`select d::date::text as at, ${sums} from generate_series((now() at time zone 'Africa/Nairobi')::date - 29, (now() at time zone 'Africa/Nairobi')::date, '1 day') d
      left join scoring_events e on e.profile_id = $1 and not e.is_voided and (e.created_at at time zone 'Africa/Nairobi')::date = d::date group by d order by d`, [id]),
    many(`select d::date::text as at, ${sums} from generate_series(date_trunc('month', now() at time zone 'Africa/Nairobi') - interval '6 months', date_trunc('month', now() at time zone 'Africa/Nairobi'), '1 month') d
      left join scoring_events e on e.profile_id = $1 and not e.is_voided and date_trunc('month', e.created_at at time zone 'Africa/Nairobi') = d group by d order by d`, [id]),
  ]);
  return { days, months };
}
// Who is asking: their profile, numbers and settings. The dashboard passes in the details it has already asked for.
async function aboutMe(ctx, details) {
  if (!ctx.user) fail(401, 'Sign in first.');
  let profile = await profileFor(ctx.user);
  if (!profile && ctx.user.own && await claimGuest(ctx.user)) profile = await profileFor(ctx.user);
  if (!profile) return { profile: null, anonymous: ctx.user.anonymous, email: ctx.user.email, admin: await isAdmin(ctx.user) };
  if (!profile.welcomed_at && !ctx.user.anonymous && ctx.user.email) one('update profiles set welcomed_at = now() where id = $1 and welcomed_at is null returning id', [profile.id]).then((first) => first && welcome(ctx.user.email, profile.username, profile.id)).catch((e) => console.error('welcome email failed:', e.message));
  const [social, stats, cfg, appeal, admin] = await Promise.all([
    details ? details.then((d) => d._social.map(({ is_verified, ...x }) => ({ ...x, verified: is_verified }))) : many('select platform, handle, url, is_verified as verified, verification_code as code, verification_requested_at as requested from social_accounts where profile_id = $1 order by created_at', [profile.id]),
    details ? details.then((d) => d.stats) : statsFor(profile.id, profile.county_id),
    gameConfig(),
    profile.status === 'active' ? null : one('select status, created_at from account_appeals where profile_id = $1 order by created_at desc limit 1', [profile.id]),
    isAdmin(ctx.user),
  ]);
  const county = countyById(profile.county_id);
  return {
    profile: { id: profile.id, username: profile.username, avatar: profile.avatar, banner: profile.banner, role: profile.role_badge, showcase: profile.showcase, county: county.name, countyId: profile.county_id, countySlug: county.slug, website: profile.website, websitePaid: !!profile.website_paid_at, showSocial: profile.show_social, allowIndexing: profile.allow_indexing, status: profile.status, reason: profile.status_reason, since: profile.created_at },
    social, stats, email: ctx.user.email, anonymous: ctx.user.anonymous, admin, appeal, countyChangeDays: cfg.county_change_days, websiteSales: !!config.paystackSecret,
  };
}

const routes = {
  'GET /api/home': async () => [await home(), PUBLIC],
  'GET /api/leaderboard/counties': async ({ q }) => [await countyBoard(scopeOf(q.get('scope')), periodOf(q.get('period'))), PUBLIC],
  'GET /api/leaderboard/players': async ({ q }) => [await playerBoard({
    scope: scopeOf(q.get('scope')), period: periodOf(q.get('period')), county: countyBySlug(q.get('county') ?? '')?.id ?? null,
    q: words(q.get('q'), 40), sort: q.get('sort') ?? 'points', page: pageOf(q.get('page')),
  }), PUBLIC],
  'GET /api/leaderboard/streaks': async ({ q }) => [await streakBoard({ scope: scopeOf(q.get('scope')), type: q.get('type') === 'best' ? 'best' : 'current', page: pageOf(q.get('page')) }), PUBLIC],
  'GET /api/leaderboard/fame': async ({ q }) => [await hallOfFame(scopeOf(q.get('scope'))), PUBLIC],

  // The daily quiz.
  'GET /api/daily': async (ctx) => [await dailyFor(ctx.user && await profileFor(ctx.user))],
  'POST /api/daily/next': async (ctx) => {
    const p = await active(ctx);
    if (!allow(`daily:${p.id}`, 60, 600)) fail(429, 'Slow down a little, then try again.');
    return [await nextQuestion(p)];
  },
  'POST /api/daily/answer': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (!Number.isInteger(b.index) || !(b.choice === null || [0, 1, 2, 3].includes(b.choice))) fail(400, 'That answer did not arrive properly.');
    return [await answerQuestion(p, b.index, b.choice) ?? fail(409, 'That question is already answered.')];
  },

  'GET /api/county/:slug': async ({ p }) => {
    const c = countyBySlug(p.slug) ?? fail(404, 'We could not find that county.');
    const [overall, ...cats] = await Promise.all([countyBoard(), ...CATEGORIES.map((s) => countyBoard(s.id))]);
    const find = (b) => b.find((r) => r.id === c.id);
    return [{ ...c, overall: find(overall), categories: CATEGORIES.map(({ id }, i) => ({ category: id, rank: find(cats[i]).rank, points: find(cats[i]).points })), players: (await playerBoard({ county: c.id })).rows.slice(0, 10) }, PUBLIC];
  },
  'GET /api/player/:username': async ({ p }) => {
    const found = await findPlayer(p.username) ?? fail(404, 'We could not find that player.');
    const [{ _id, _social, ...profile }, past] = await Promise.all([profileDetails(found), history(found.id)]);
    return [{ ...profile, history: past, online: players.has(_id) }];
  },
  'GET /api/player/:username/matches': async ({ p, q }) => {
    const { _id } = await publicProfile(p.username) ?? fail(404, 'We could not find that player.');
    return [await history(_id, pageOf(q.get('page')))];
  },
  'GET /api/result/:slug': async ({ p }) => [await getShare(p.slug) ?? fail(404, 'We could not find that result.')],

  'GET /api/me': async (ctx) => [await aboutMe(ctx)],
  // Reminders. The browser gives us an address that only its own push service understands.
  'GET /api/push/key': async () => [{ key: await publicKey() }],
  'PUT /api/me/push': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (!allow(`push:${p.id}`, 30, 3600)) fail(429, 'You have changed this a lot. Try again later.');
    if (!validSubscription(b)) fail(400, 'This browser cannot get reminders.');
    await db.query(`insert into private.push_subscriptions (endpoint, profile_id, p256dh, auth, evening, county) values ($1,$2,$3,$4,$5,$6)
      on conflict (endpoint) do update set profile_id = $2, p256dh = $3, auth = $4, evening = $5, county = $6`, [b.endpoint, p.id, b.keys.p256dh, b.keys.auth, b.evening !== false, b.county !== false]);
    await db.query('delete from private.push_subscriptions where profile_id = $1 and endpoint not in (select endpoint from private.push_subscriptions where profile_id = $1 order by created_at desc limit 8)', [p.id]);
    return [{ ok: true }];
  },
  'DELETE /api/me/push': async (ctx) => {
    const p = await me(ctx), b = await readJson(ctx.req);
    await db.query('delete from private.push_subscriptions where endpoint = $1 and profile_id = $2', [String(b.endpoint), p.id]);
    return [{ ok: true }];
  },
  // Everything the dashboard shows, in one answer.
  'GET /api/me/dash': async (ctx) => {
    const p = ctx.user && await profileFor(ctx.user);
    if (p?.status !== 'active') return [{ me: await aboutMe(ctx) }];
    ctx.user.profile = p;
    const details = profileDetails(p);
    const [me, { _id, _social, ...player }, past, activity] = await Promise.all([aboutMe(ctx, details), details, history(p.id), activityOf(p.id)]);
    return [{ me, player: { ...player, history: past, online: players.has(p.id) }, activity }];
  },

  // Log in, or make an account, with a code sent by email.
  'POST /api/login/code': async (ctx) => {
    const b = await readJson(ctx.req), email = words(b.email, 254).toLowerCase();
    if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email)) fail(400, 'That email address does not look right.');
    if (!config.resendKey) fail(503, 'Logging in by email is not ready yet. You can still play as a guest.');
    if (!allow(`code-ip:${ctx.ip}`, 30, 3600) || !allow(`code:${email}`, 6, 3600)) fail(429, 'Too many codes sent. Wait an hour, then try again.');
    if (b.admin === true && !(await isAdminEmail(email))) fail(403, 'You are not an admin. This email cannot open the admin page.');
    if (!(await loginCode(email, await newCode(email), b.admin === true ? '/admin' : '/join'))) fail(502, 'The email could not be sent. Check the address, or try again in a minute.');
    return [{ ok: true }];
  },
  'POST /api/login': async (ctx) => {
    const b = await readJson(ctx.req), email = words(b.email, 254).toLowerCase(), code = words(b.code, 12);
    if (!allow(`login:${ctx.ip}`, 40, 900)) fail(429, 'Too many tries. Wait a few minutes.');
    const key = /^\d{6}$/.test(code) && await useCode(email, code);
    if (!key) fail(403, 'That code is wrong or too old. Check it, or ask for a new one.');
    return [{ key }];
  },
  'POST /api/logout': async (ctx) => { await endSession(/^Bearer (.+)$/.exec(ctx.req.headers.authorization ?? '')?.[1]); return [{ ok: true }]; },

  'POST /api/profile': async (ctx) => {
    if (!ctx.user) fail(401, 'We could not start your session. Try again.');
    if (!allow(`signup:${ctx.ip}`, 60, 3600)) fail(429, 'Too many new profiles from your network. Try again in an hour.');
    const b = await readJson(ctx.req);
    const county = countyById(Number(b.countyId)) ?? fail(400, 'Choose your county.');
    if (await profileFor(ctx.user)) fail(409, 'You already have a profile on this device.');
    if (!(await checkHuman(b.turnstile, ctx.ip))) fail(403, 'We could not confirm you are human. Reload the page and try again.');
    const banner = Object.hasOwn(BANNERS, b.banner ?? '') ? b.banner : 'forest';
    const avatar = validLook(b.avatar) ? b.avatar : randomCharacter();
    const wanted = b.username == null || b.username === '' ? null : nameOf(b.username);
    const profile = await tx(async (c) => {
      for (let n = 0; n < 12; n++) {
        const { rows } = await c.query('insert into profiles (auth_user_id, username, county_id, avatar, banner) values ($1,$2,$3,$4,$5) on conflict do nothing returning id, username', [ctx.user.userId, wanted ?? guestName(), county.id, avatar, banner]);
        if (!rows[0]) { if (wanted) fail(409, 'That username is taken. Try another.'); continue; }
        const id = rows[0].id;
        if (ctx.user.guestKey) await c.query('insert into private.guest_keys (key_hash, profile_id) values ($1,$2)', [ctx.user.guestKey, id]);
        await c.query('insert into player_statistics (profile_id) values ($1)', [id]);
        await c.query('insert into player_category_statistics (profile_id, category_id) select $1, id from categories', [id]);
        await c.query("insert into player_streaks (profile_id, scope) select $1::uuid, id from categories union all select $1::uuid, 'overall'", [id]);
        return rows[0];
      }
      return fail(409, 'We could not create that profile. Try again.');
    });
    return [profile];
  },

  // Social links show as "Follow me" icons. One per platform.
  'PUT /api/me/social': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (!allow(`social:${p.id}`, 30, 3600)) fail(429, 'You have changed your links a lot. Try again later.');
    let link;
    try { link = parseSocialUrl(b.url); } catch (e) { fail(400, e.message); }
    await tx(async (c) => {
      const { rows: [old] } = await c.query('select handle from social_accounts where profile_id = $1 and platform = $2', [p.id, link.platform]);
      if (old?.handle.toLowerCase() === link.handle.toLowerCase()) return;
      await c.query('delete from social_accounts where profile_id = $1 and platform = $2', [p.id, link.platform]);
      await c.query('insert into social_accounts (profile_id, platform, handle, url) values ($1,$2,$3,$4)', [p.id, link.platform, link.handle, link.url]);
      if (!old) await c.query('update profiles set show_social = true where id = $1 and (select count(*) from social_accounts where profile_id = $1) = 1', [p.id]);
    });
    return [{ platform: link.platform, name: PLATFORM_NAMES[link.platform] }];
  },
  'DELETE /api/me/social/:platform': async (ctx) => {
    const p = await active(ctx);
    await db.query('delete from social_accounts where profile_id = $1 and platform = $2', [p.id, ctx.p.platform]);
    return [{ ok: true }];
  },

  'PATCH /api/me': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (typeof b.showSocial === 'boolean') await db.query('update profiles set show_social = $2 where id = $1', [p.id, b.showSocial]);
    if (typeof b.allowIndexing === 'boolean') await db.query('update profiles set allow_indexing = $2 where id = $1', [p.id, b.allowIndexing]);
    const live = players.get(p.id)?.profile ?? {};
    if (b.avatar !== undefined) {
      if (!validLook(b.avatar)) fail(400, 'That look is not in the wardrobe.');
      await db.query('update profiles set avatar = $2 where id = $1', [p.id, b.avatar]);
      live.avatar = b.avatar;
    }
    if (b.banner !== undefined) {
      if (!Object.hasOwn(BANNERS, b.banner)) fail(400, 'Choose one of the banners.');
      await db.query('update profiles set banner = $2 where id = $1', [p.id, b.banner]);
    }
    if (b.role !== undefined) {
      if (b.role !== null && !Object.hasOwn(ROLES, b.role)) fail(400, 'Choose one of the badges.');
      await db.query('update profiles set role_badge = $2 where id = $1', [p.id, b.role]);
    }
    if (b.showcase !== undefined) {
      const picks = Array.isArray(b.showcase) ? [...new Set(b.showcase)] : [];
      if (picks.length > SHOWCASE_MAX) fail(400, `Choose up to ${SHOWCASE_MAX}.`);
      const have = (await publicProfile(p.username)).earned;
      if (picks.some((x) => !have.includes(x))) fail(403, 'You have not earned that one yet.');
      await db.query('update profiles set showcase = $2 where id = $1', [p.id, picks]);
    }
    if (b.username !== undefined && b.username !== p.username) {
      const name = nameOf(b.username);
      if (!allow(`rename:${p.id}`, 6, 86400)) fail(429, 'You have changed your username a lot today. Try again tomorrow.');
      try { await db.query('update profiles set username = $2 where id = $1', [p.id, name]); } catch (e) { if (e.code === '23505') fail(409, 'That username is taken. Try another.'); throw e; }
      live.username = name;
    }
    if (b.website !== undefined) {
      if (!p.website_paid_at) fail(403, 'Pay for the website link first.');
      let site = null;
      if (b.website) try { site = parseWebsite(b.website); } catch (e) { fail(400, e.message); }
      if (site && RUDE.test(site)) fail(400, 'That address cannot be shown here.');
      await db.query('update profiles set website = $2 where id = $1', [p.id, site]);
    }
    if (b.avatar !== undefined || b.role !== undefined || b.username !== undefined) clearBoards();
    if (b.countyId != null && Number(b.countyId) !== p.county_id) {
      const county = countyById(Number(b.countyId)) ?? fail(400, 'Choose a county.');
      if (byPlayer.has(p.id) && ['matched', 'countdown', 'question', 'reveal'].includes(byPlayer.get(p.id).state)) fail(409, 'Finish your match first.');
      const days = (await gameConfig()).county_change_days ?? 30;
      const played = await one('select 1 from scoring_events where profile_id = $1 limit 1', [p.id]);
      const since = p.county_changed_at ?? p.created_at;
      const wait = Math.ceil(days - (Date.now() - since) / 86400000);
      if (played && wait > 0) fail(403, `You can change county again in ${wait} day${wait === 1 ? '' : 's'}. Points you have earned stay with your old county.`);
      await db.query('update profiles set county_id = $2, county_changed_at = now() where id = $1', [p.id, county.id]);
      const livePlayer = players.get(p.id);
      if (livePlayer) livePlayer.profile.county_id = county.id;
    }
    return [{ ok: true }];
  },

  'DELETE /api/me': async (ctx) => {
    const p = await me(ctx);
    if (byPlayer.has(p.id)) byPlayer.get(p.id).quit(p.id);
    await tx(async (c) => {
      await c.query('delete from social_accounts where profile_id = $1', [p.id]);
      await c.query('delete from active_sessions where profile_id = $1', [p.id]);
      await c.query('delete from shareable_results where profile_id = $1', [p.id]);
      await c.query("update profiles set status = 'deleted', username = 'deleted-' || left(id::text, 8), show_social = false, allow_indexing = false, role_badge = null, showcase = '{}', website = null, auth_user_id = null where id = $1", [p.id]);
      await c.query('delete from private.push_subscriptions where profile_id = $1', [p.id]);
      await c.query('delete from private.guest_keys where profile_id = $1', [p.id]);
      await c.query('delete from private.email_claims where profile_id = $1', [p.id]);
      await c.query('delete from friends where profile_id = $1 or friend_id = $1', [p.id]);
      await c.query('delete from private.accounts where id = $1', [ctx.user.userId]);
    });
    players.get(p.id)?.socket.close(4002, 'Account deleted');
    return [{ ok: true }];
  },

  'GET /api/me/activity': async (ctx) => [await activityOf((await me(ctx)).id)],
  // A guest is about to prove an email is theirs. Remember which profile to hand over when they do.
  'POST /api/me/claim': async (ctx) => {
    const p = await active(ctx), email = words((await readJson(ctx.req)).email, 254).toLowerCase();
    if (!ctx.user.guestKey) fail(400, 'You are already logged in.');
    if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'Type your email address.');
    if (!allow(`claim:${p.id}`, 10, 3600)) fail(429, 'Too many tries. Wait an hour, then try again.');
    await tx(async (c) => {
      await c.query('delete from private.email_claims where profile_id = $1 or expires_at < now()', [p.id]);
      await c.query("insert into private.email_claims (email, profile_id) values ($1,$2) on conflict (email) do update set profile_id = $2, expires_at = now() + interval '1 hour'", [email, p.id]);
    });
    return [{ ok: true }];
  },

  // A private list of friends. It shows only what is already public on their profiles, and nobody is told they were added.
  'GET /api/friends': async (ctx) => {
    const p = await active(ctx);
    const rows = await many(`select p.id, p.username, p.avatar, p.county_id, s.points, s.matches, s.wins, coalesce(k.current, 0) as streak
      from friends f join profiles p on p.id = f.friend_id join player_statistics s on s.profile_id = p.id left join player_streaks k on k.profile_id = p.id and k.scope = 'overall'
      where f.profile_id = $1 and p.status = 'active' order by s.points desc, p.username limit ${MAX_FRIENDS}`, [p.id]);
    return [rows.map(({ id, county_id, ...r }) => ({ ...r, county: countyById(county_id).name, winRate: r.matches ? Math.round((r.wins / r.matches) * 100) : 0, online: players.has(id) }))];
  },
  'GET /api/friends/:username': async (ctx) => {
    const p = await active(ctx);
    return [{ friend: !!(await one('select 1 from friends f join profiles o on o.id = f.friend_id where f.profile_id = $1 and lower(o.username) = lower($2)', [p.id, ctx.p.username])) }];
  },
  'PUT /api/friends/:username': async (ctx) => {
    const p = await active(ctx);
    if (!allow(`friend:${p.id}`, 60, 600)) fail(429, 'You are adding friends very quickly. Wait a few minutes.');
    const o = await one("select id, username from profiles where lower(username) = lower($1) and status = 'active'", [words(ctx.p.username, 40)]) ?? fail(404, 'We could not find that player. Check the spelling of the username.');
    if (o.id === p.id) fail(400, 'That is you.');
    const { n } = await one('select count(*)::int as n from friends where profile_id = $1', [p.id]);
    if (n >= MAX_FRIENDS) fail(400, `You can add up to ${MAX_FRIENDS} friends.`);
    await db.query('insert into friends (profile_id, friend_id) values ($1,$2) on conflict do nothing', [p.id, o.id]);
    return [{ username: o.username }];
  },
  'DELETE /api/friends/:username': async (ctx) => {
    const p = await me(ctx);
    await db.query('delete from friends where profile_id = $1 and friend_id = (select id from profiles where lower(username) = lower($2))', [p.id, ctx.p.username]);
    return [{ ok: true }];
  },
  'POST /api/me/verify': async (ctx) => {
    const p = await active(ctx);
    await db.query('update social_accounts set verification_requested_at = now() where profile_id = $1 and not is_verified', [p.id]);
    return [{ ok: true }];
  },
  'POST /api/appeal': async (ctx) => {
    const p = await me(ctx), b = await readJson(ctx.req);
    if (p.status === 'active') fail(400, 'Your account is not suspended.');
    const message = words(b.message, 2000);
    if (message.length < 10) fail(400, 'Tell us a little more about what happened.');
    const r = await one('insert into account_appeals (profile_id, message) values ($1,$2) on conflict do nothing returning id', [p.id, message]);
    if (!r) fail(409, 'You already have an appeal waiting for a reply.');
    return [{ ok: true }];
  },

  'POST /api/challenge': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (!categoryById(b.category) || !DIFFICULTIES.includes(b.difficulty)) fail(400, 'Choose a category and a level.');
    if (!allow(`challenge:${p.id}`, 20, 600)) fail(429, 'You have made a lot of challenges. Wait a few minutes.');
    return [await createChallenge(p.id, { category: b.category, difficulty: b.difficulty, opponent: b.opponent ? words(b.opponent, 40) : null })];
  },
  'GET /api/challenge/:code': async ({ p }) => {
    const c = await one(`select c.category_id as category, c.difficulty, p.username, p.county_id, c.status = 'open' and c.expires_at > now() as open
      from friend_challenges c join profiles p on p.id = c.creator_id where c.code = $1`, [p.code]) ?? fail(404, 'We could not find that challenge.');
    return [{ category: c.category, difficulty: c.difficulty, from: c.username, county: countyById(c.county_id).name, open: c.open }];
  },

  'POST /api/share': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (!SHARE_KINDS.includes(b.kind)) fail(400, 'Unknown card.');
    if (b.kind.startsWith('category') && !categoryById(b.category)) fail(400, 'Choose a category.');
    if (!allow(`share:${p.id}`, 30, 600)) fail(429, 'You have made a lot of cards. Wait a few minutes.');
    return [await createShare(p, b.kind, b.category)];
  },

  'GET /api/match/:id/review': async (ctx) => {
    const p = await me(ctx);
    const rows = await many(
      `select q.id, q.position, q.type, q.text, q.payload, q.options, q.correct_index as correct, q.explanation, a.selected_index as choice
       from match_questions q join matches m on m.id = q.match_id
       join match_players mp on mp.match_id = q.match_id and mp.profile_id = $2
       join match_answers a on a.match_question_id = q.id and a.profile_id = $2
       where q.match_id = $1 and m.status <> 'active' order by q.position`, [uuid(ctx.p.id), p.id]);
    if (!rows.length) fail(404, 'We could not find that match.');
    return [rows];
  },
  'POST /api/report/question': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (!REPORT_QUESTION_REASONS.includes(b.reason)) fail(400, 'Choose a reason.');
    const ok = await one(
      `insert into question_reports (reporter_id, match_question_id, reason, details)
       select $1, q.id, $3, $4 from match_questions q join match_players mp on mp.match_id = q.match_id and mp.profile_id = $1 where q.id = $2
       on conflict do nothing returning id`, [p.id, uuid(b.questionId), b.reason, words(b.details, 1000)]);
    return [{ ok: true, repeated: !ok }];
  },
  'POST /api/report/player': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (!REPORT_PLAYER_REASONS.includes(b.reason)) fail(400, 'Choose a reason.');
    if (!allow(`report:${p.id}`, 10, 3600)) fail(429, 'You have sent a lot of reports. Try again later.');
    const target = await one("select id from profiles where lower(username) = lower($1) and status <> 'deleted'", [words(b.username, 40)]) ?? fail(404, 'We could not find that player.');
    if (target.id === p.id) fail(400, 'You cannot report yourself.');
    const matchId = b.matchId ? (await one('select match_id from match_players where match_id = $1 and profile_id = $2', [uuid(b.matchId), p.id]))?.match_id : null;
    const ok = await one('insert into player_reports (reporter_id, reported_id, match_id, reason, details) values ($1,$2,$3,$4,$5) on conflict do nothing returning id', [p.id, target.id, matchId ?? null, b.reason, words(b.details, 1000)]);
    return [{ ok: true, repeated: !ok }];
  },
};

const compiled = [];
export function register(table) {
  for (const [key, fn] of Object.entries(table)) {
    const [method, path] = key.split(' ');
    compiled.push({ method, fn, re: new RegExp('^' + path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$') });
  }
}
register(routes);

export async function handleApi(ctx) {
  const { req, res, path } = ctx;
  let known = false;
  for (const r of compiled) {
    const m = r.re.exec(path);
    if (!m) continue;
    known = true;
    if (r.method !== req.method && !(r.method === 'GET' && req.method === 'HEAD')) continue;
    let p;
    try { p = Object.fromEntries(Object.entries(m.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)])); } catch { fail(400, 'Unknown address.'); }
    const [data, cache] = await r.fn({ ...ctx, p });
    return data?.download
      ? (res.writeHead(200, { 'content-type': data.type, 'content-disposition': `attachment; filename="${data.download}"`, 'cache-control': 'no-store' }), res.end(data.body))
      : json(req, res, 200, data, cache);
  }
  return fail(known ? 405 : 404, 'Nothing here.');
}
