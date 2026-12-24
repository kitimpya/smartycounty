import { db, one, many, tx, gameConfig } from '../db.js';
import { profileFor, isAdmin, checkHuman, allow } from '../auth.js';
import { json, fail, readJson } from './kit.js';
import { countyBoard, playerBoard, streakBoard, home, publicProfile, history, statsFor, clearBoards } from '../rankings.js';
import { createShare, getShare, SHARE_KINDS } from '../share.js';
import { createChallenge } from '../game/lobby.js';
import { byPlayer } from '../game/match.js';
import { players } from '../game/hub.js';
import { ANIMALS, ROLES, SHOWCASE_MAX } from '../../shared/showcase.js';
import { parseSocialUrl, usernameFrom } from '../../shared/social.js';
import { countyById, countyBySlug } from '../../shared/counties.js';
import { CATEGORIES, categoryById, DIFFICULTIES, PERIODS, REPORT_PLAYER_REASONS, REPORT_QUESTION_REASONS } from '../../shared/game.js';

const RESERVED = /^(admin|administrator|moderator|mod|smarty.?county|support|official|system|staff|deleted.*)$/i;
const RUDE = /(fuck|cunt|nigg|faggot|rape|porn|malaya|matako|kuma(mako)?$)/i;
const scopeOf = (v) => (v == null || v === 'overall' ? 'overall' : categoryById(v) ? v : fail(400, 'Unknown category.'));
const periodOf = (v) => (v == null ? 'all' : PERIODS.includes(v) ? v : fail(400, 'Unknown period.'));
const pageOf = (v) => Math.min(400, Math.max(1, Number.parseInt(v, 10) || 1));
const uuid = (v) => (/^[0-9a-f-]{36}$/i.test(v ?? '') ? v : fail(400, 'Unknown item.'));
const words = (v, max) => String(v ?? '').trim().slice(0, max);
const PUBLIC = 'public, max-age=0, s-maxage=5'; // a CDN may hold it for 5 seconds, browsers always ask

const me = async (ctx) => (ctx.user && await profileFor(ctx.user.userId)) || fail(401, 'Create a profile first.');
const active = async (ctx) => { const p = await me(ctx); return p.status === 'active' ? p : fail(403, 'Your account is suspended.'); };

export const routes = {
  'GET /api/home': async () => [await home(), PUBLIC],
  'GET /api/leaderboard/counties': async ({ q }) => [await countyBoard(scopeOf(q.get('scope')), periodOf(q.get('period'))), PUBLIC],
  'GET /api/leaderboard/players': async ({ q }) => [await playerBoard({
    scope: scopeOf(q.get('scope')), period: periodOf(q.get('period')), county: countyBySlug(q.get('county') ?? '')?.id ?? null,
    q: words(q.get('q'), 40), sort: q.get('sort') ?? 'points', page: pageOf(q.get('page')),
  }), PUBLIC],
  'GET /api/leaderboard/streaks': async ({ q }) => [await streakBoard({ scope: scopeOf(q.get('scope')), type: q.get('type') === 'best' ? 'best' : 'current', page: pageOf(q.get('page')) }), PUBLIC],

  'GET /api/county/:slug': async ({ p }) => {
    const c = countyBySlug(p.slug) ?? fail(404, 'We could not find that county.');
    const [overall, ...cats] = await Promise.all([countyBoard(), ...CATEGORIES.map((s) => countyBoard(s.id))]);
    const find = (b) => b.find((r) => r.id === c.id);
    return [{ ...c, overall: find(overall), categories: CATEGORIES.map(({ id }, i) => ({ category: id, rank: find(cats[i]).rank, points: find(cats[i]).points })), players: (await playerBoard({ county: c.id })).rows.slice(0, 10) }, PUBLIC];
  },
  'GET /api/player/:username': async ({ p }) => {
    const { _id, ...profile } = await publicProfile(p.username) ?? fail(404, 'We could not find that player.');
    return [{ ...profile, history: await history(_id), online: players.has(_id) }];
  },
  'GET /api/player/:username/matches': async ({ p, q }) => {
    const { _id } = await publicProfile(p.username) ?? fail(404, 'We could not find that player.');
    return [await history(_id, pageOf(q.get('page')))];
  },
  'GET /api/result/:slug': async ({ p }) => [await getShare(p.slug) ?? fail(404, 'We could not find that result.')],

  'GET /api/me': async (ctx) => {
    if (!ctx.user) fail(401, 'Sign in first.');
    const profile = await profileFor(ctx.user.userId);
    if (!profile) return [{ profile: null, admin: await isAdmin(ctx.user) }];
    const social = await many('select platform, handle, url, is_verified as verified, verification_code as code, verification_requested_at as requested from social_accounts where profile_id = $1', [profile.id]);
    const cfg = await gameConfig();
    const appeal = profile.status === 'active' ? null : await one('select status, created_at from account_appeals where profile_id = $1 order by created_at desc limit 1', [profile.id]);
    return [{
      profile: { id: profile.id, username: profile.username, avatar: profile.avatar, role: profile.role_badge, showcase: profile.showcase, county: countyById(profile.county_id).name, countyId: profile.county_id, countySlug: countyById(profile.county_id).slug, showSocial: profile.show_social, allowIndexing: profile.allow_indexing, status: profile.status, reason: profile.status_reason, since: profile.created_at },
      social, stats: await statsFor(profile.id, profile.county_id), email: ctx.user.email, anonymous: ctx.user.anonymous, admin: await isAdmin(ctx.user), appeal, countyChangeDays: cfg.county_change_days,
    }];
  },

  'POST /api/profile': async (ctx) => {
    if (!ctx.user) fail(401, 'We could not start your session. Try again.');
    if (!allow(`signup:${ctx.ip}`, 60, 3600)) fail(429, 'Too many new profiles from your network. Try again in an hour.');
    const b = await readJson(ctx.req);
    let link;
    try { link = parseSocialUrl(b.url); } catch (e) { fail(400, e.message); }
    const county = countyById(Number(b.countyId)) ?? fail(400, 'Choose your county.');
    if (await profileFor(ctx.user.userId)) fail(409, 'You already have a profile on this device.');
    if (!(await checkHuman(b.turnstile, ctx.ip))) fail(403, 'We could not confirm you are human. Reload the page and try again.');
    const animals = Object.keys(ANIMALS), avatar = Object.hasOwn(ANIMALS, b.avatar) ? b.avatar : animals[Math.floor(Math.random() * animals.length)];
    let base = usernameFrom(link);
    if (RESERVED.test(base) || RUDE.test(base)) base = 'Player';
    const profile = await tx(async (c) => {
      for (let n = 0; n < 12; n++) {
        const name = n === 0 && base !== 'Player' ? base : `${base.slice(0, 30)}_${n < 4 ? n + 1 : Math.floor(1000 + Math.random() * 899999)}`;
        const { rows } = await c.query('insert into profiles (auth_user_id, username, county_id, avatar) values ($1,$2,$3,$4) on conflict do nothing returning id, username', [ctx.user.userId, name, county.id, avatar]);
        if (!rows[0]) continue;
        const id = rows[0].id;
        await c.query('insert into social_accounts (profile_id, platform, handle, url) values ($1,$2,$3,$4)', [id, link.platform, link.handle, link.url]);
        await c.query('insert into player_statistics (profile_id) values ($1)', [id]);
        await c.query('insert into player_category_statistics (profile_id, category_id) select $1, id from categories', [id]);
        await c.query("insert into player_streaks (profile_id, scope) select $1::uuid, id from categories union all select $1::uuid, 'overall'", [id]);
        return rows[0];
      }
      return fail(409, 'We could not create that profile. Try again.');
    });
    return [{ ...profile, changedName: profile.username.toLowerCase() !== link.handle.toLowerCase() }];
  },

  'PATCH /api/me': async (ctx) => {
    const p = await active(ctx), b = await readJson(ctx.req);
    if (typeof b.showSocial === 'boolean') await db.query('update profiles set show_social = $2 where id = $1', [p.id, b.showSocial]);
    if (typeof b.allowIndexing === 'boolean') await db.query('update profiles set allow_indexing = $2 where id = $1', [p.id, b.allowIndexing]);
    const live = players.get(p.id)?.profile ?? {};
    if (b.avatar !== undefined) {
      if (!Object.hasOwn(ANIMALS, b.avatar)) fail(400, 'Choose one of the animals.');
      await db.query('update profiles set avatar = $2 where id = $1', [p.id, b.avatar]);
      live.avatar = b.avatar;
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
    if (b.avatar !== undefined || b.role !== undefined) clearBoards();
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
      await c.query("update profiles set status = 'deleted', username = 'deleted-' || left(id::text, 8), show_social = false, allow_indexing = false, role_badge = null, showcase = '{}', auth_user_id = null where id = $1", [p.id]);
      await c.query('delete from auth.users where id = $1', [ctx.user.userId]);
    });
    players.get(p.id)?.socket.close(4002, 'Account deleted');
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
