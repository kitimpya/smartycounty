import { many, one, db } from './db.js';
import { broadcast, online } from './game/hub.js';
import { countyById } from '../shared/counties.js';
import { CATEGORIES } from '../shared/game.js';
import { earned } from '../shared/showcase.js';

/* A small cache in front of the public boards. It empties when a ranked match ends. */
const cache = new Map();
let version = 0;
async function cached(key, make, ttl = 15000) {
  const hit = cache.get(key), age = hit && Date.now() - hit.at;
  if (hit?.version === version && age < ttl) return hit.value;
  // A copy a little past its time still goes out at once, and the next one is fetched behind it.
  if (hit?.version === version && hit.done && age < 120000) {
    if (!hit.busy) { hit.busy = true; make().then((v) => { if (hit.version === version) cache.set(key, { value: Promise.resolve(v), version, at: Date.now(), done: true }); }, () => { hit.busy = false; }); }
    return hit.value;
  }
  const value = make();
  if (cache.size > 500) cache.clear();
  const entry = { value, version, at: Date.now() };
  cache.set(key, entry);
  value.then(() => { entry.done = true; }, () => { if (cache.get(key) === entry) cache.delete(key); });
  return value;
}
let pending = null;
export function matchFinished() {
  pending ??= setTimeout(() => { pending = null; version++; broadcast({ t: 'scores' }); }, 1500);
}
// The front page and main rankings are always in memory, so no visitor waits for them.
export function keepBoards() { const go = () => Promise.all([home(), streakBoard({}), hallOfFame()]).catch(() => {}); setInterval(go, 45000).unref(); return go(); }
export const clearBoards = () => { version++; };

const start = (period) => `date_trunc('${{ day: 'day', week: 'week', month: 'month' }[period]}', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi'`;
const pct = (n, of) => (of ? Math.round((n / of) * 1000) / 10 : 0);
const rates = (r) => ({ winRate: pct(r.wins, r.matches), accuracy: pct(r.correct, r.matches * 5) });

export const countyBoard = (scope = 'overall', period = 'all') => cached(`c:${scope}:${period}`, async () => {
  const cat = scope === 'overall' ? null : scope;
  const totals = period === 'all'
    ? (cat ? 'select county_id, points, matches, wins, losses, draws, correct from county_category_statistics where category_id = $1'
      : 'select county_id, points, matches, wins, losses, draws, correct from county_statistics where $1::text is null')
    : `select county_id, sum(points)::int as points, count(*)::int as matches, count(*) filter (where outcome='win')::int as wins,
         count(*) filter (where outcome='loss')::int as losses, count(*) filter (where outcome='draw')::int as draws, sum(correct)::int as correct
       from scoring_events where not is_voided and created_at >= ${start(period)} and ($1::text is null or category_id = $1) group by county_id`;
  const activeSince = period === 'all' ? "now() - interval '30 days'" : start(period);
  const rows = await many(
    `with t as (${totals}),
      act as (select county_id, count(distinct profile_id)::int as n from scoring_events where not is_voided and created_at >= ${activeSince} and ($1::text is null or category_id = $1) group by county_id),
      past as (select county_id, rank from county_rank_history where scope = coalesce($1, 'overall') and day = (select max(day) from county_rank_history where day < (now() at time zone 'Africa/Nairobi')::date))
     select c.id, c.name, c.slug, coalesce(t.points,0)::int as points, coalesce(t.matches,0) as matches, coalesce(t.wins,0) as wins,
       coalesce(t.losses,0) as losses, coalesce(t.draws,0) as draws, coalesce(t.correct,0) as correct, coalesce(act.n,0) as active,
       rank() over (order by coalesce(t.points,0) desc)::int as rank, past.rank as past_rank
     from counties c left join t on t.county_id = c.id left join act on act.county_id = c.id left join past on past.county_id = c.id
     order by points desc, c.name`, [cat]);
  return rows.map(({ past_rank, ...r }) => ({ ...r, ...rates(r), move: period === 'all' && past_rank && r.points ? past_rank - r.rank : 0 }));
});

const SORTS = { points: 'points', wins: 'wins', matches: 'matches', winRate: 'wins::float / nullif(matches, 0)', streak: 'streak', best: 'best' };
export const PAGE = 25;

export const playerBoard = ({ scope = 'overall', period = 'all', county = null, q = '', sort = 'points', page = 1 }) =>
  cached(`p:${scope}:${period}:${county}:${q}:${sort}:${page}`, async () => {
    const cat = scope === 'overall' ? null : scope;
    const totals = period === 'all'
      ? (cat ? 'select * from player_category_statistics where category_id = $1' : 'select * from player_statistics where $1::text is null')
      : `select profile_id, sum(points)::int as points, count(*)::int as matches, count(*) filter (where outcome='win')::int as wins,
           count(*) filter (where outcome='loss')::int as losses, count(*) filter (where outcome='draw')::int as draws, sum(correct)::int as correct
         from scoring_events where not is_voided and created_at >= ${start(period)} and ($1::text is null or category_id = $1) group by profile_id`;
    const rows = await many(
      `with t as (${totals}), ranked as (
         select p.id, p.username, p.avatar, p.county_id, t.points, t.matches, t.wins, t.losses, t.draws, t.correct,
           coalesce(s.current,0) as streak, coalesce(s.best,0) as best,
           rank() over (order by t.points desc)::int as rank,
           rank() over (partition by p.county_id order by t.points desc)::int as county_rank
         from t join profiles p on p.id = t.profile_id left join player_streaks s on s.profile_id = p.id and s.scope = coalesce($1, 'overall')
         where p.status = 'active' and t.matches > 0)
       select *, count(*) over ()::int as total from ranked
       where ($2::int is null or county_id = $2) and ($3 = '' or username ilike '%' || $3 || '%')
       order by ${SORTS[sort] ?? SORTS.points} desc nulls last, points desc, username limit ${PAGE} offset $4`,
      [cat, county, q.replace(/[\\%_]/g, '\\$&'), (page - 1) * PAGE]);
    return { total: rows[0]?.total ?? 0, page, size: PAGE, rows: rows.map(({ total, county_id, id, ...r }) => ({ ...r, county: countyById(county_id).name, ...rates(r) })) };
  });

export const streakBoard = ({ scope = 'overall', type = 'current', page = 1 }) => cached(`s:${scope}:${type}:${page}`, async () => {
  const col = type === 'best' ? 'best' : 'current';
  const rows = await many(
    `select p.username, p.avatar, p.county_id, s.current as streak, s.best, rank() over (order by s.${col} desc)::int as rank, count(*) over ()::int as total
     from player_streaks s join profiles p on p.id = s.profile_id
     where s.scope = $1 and s.${col} > 0 and p.status = 'active' order by s.${col} desc, p.username limit ${PAGE} offset $2`, [scope, (page - 1) * PAGE]);
  return { total: rows[0]?.total ?? 0, page, size: PAGE, rows: rows.map(({ total, county_id, ...r }) => ({ ...r, county: countyById(county_id).name })) };
});

// The three best counties and players of every month that has ended.
export const hallOfFame = (scope = 'overall') => cached(`f:${scope}`, async () => {
  const cat = scope === 'overall' ? null : scope;
  const top = (id, join, cols, where = '') => many(
    `with t as (select date_trunc('month', e.created_at at time zone 'Africa/Nairobi') as month, e.${id} as id, sum(e.points)::int as points from scoring_events e
       where not e.is_voided and e.created_at < ${start('month')} and ($1::text is null or e.category_id = $1) group by 1, 2),
     r as (select t.*, ${cols}, rank() over (partition by month order by points desc)::int as rank from t ${join} ${where})
     select * from r where rank <= 3 order by month desc, rank limit 72`, [cat]);
  const [counties, people] = await Promise.all([
    top('county_id', 'join counties x on x.id = t.id', 'x.name, x.slug'),
    top('profile_id', 'join profiles x on x.id = t.id', 'x.username, x.avatar, x.county_id', "where x.status = 'active'"),
  ]);
  const months = new Map();
  const at = (m) => { const k = new Date(m).toISOString().slice(0, 7); if (!months.has(k)) months.set(k, { month: k, counties: [], players: [] }); return months.get(k); };
  counties.forEach((r) => at(r.month).counties.push({ rank: r.rank, name: r.name, slug: r.slug, points: r.points }));
  people.forEach((r) => at(r.month).players.push({ rank: r.rank, username: r.username, avatar: r.avatar, county: countyById(r.county_id).name, points: r.points }));
  const [ever, best] = await Promise.all([countyBoard(scope), playerBoard({ scope })]);
  const all = { month: 'all', counties: ever.filter((c) => c.points > 0 && c.rank <= 3).slice(0, 3).map((c) => ({ rank: c.rank, name: c.name, slug: c.slug, points: c.points })), players: best.rows.filter((p) => p.points > 0).slice(0, 3).map((p) => ({ rank: p.rank, username: p.username, avatar: p.avatar, county: p.county, points: p.points })) };
  return [...(all.counties.length ? [all] : []), ...[...months.values()].sort((a, b) => b.month.localeCompare(a.month))];
}, 60000);

export async function home() {
  const [counties, playersTop, leaders] = await Promise.all([countyBoard(), playerBoard({}), categoryLeaders()]);
  return {
    online: online(),
    counties: counties.filter((c) => c.points > 0).slice(0, 5).map(({ rank, name, slug, points }) => ({ rank, name, slug, points })),
    players: playersTop.rows.slice(0, 5).map(({ rank, username, avatar, county, points }) => ({ rank, username, avatar, county, points })),
    leaders,
  };
}

const categoryLeaders = () => cached('leaders', async () => {
  const boards = await Promise.all(CATEGORIES.map((c) => countyBoard(c.id)));
  return Object.fromEntries(CATEGORIES.map((c, i) => [c.id, boards[i][0].points ? { county: boards[i][0].name, points: boards[i][0].points } : null]));
});

export const findPlayer = (username) => one("select id, username, county_id, avatar, banner, role_badge, showcase, website, website_paid_at, show_social, allow_indexing, created_at from profiles where lower(username) = lower($1) and status = 'active'", [username]);
export async function publicProfile(username) {
  const p = await findPlayer(username);
  return p && profileDetails(p);
}
export async function profileDetails(p) {
  const [stats, cats, streaks, badges, social] = await Promise.all([
    statsFor(p.id, p.county_id),
    many('select category_id as id, points, matches, wins, losses, draws, correct from player_category_statistics where profile_id = $1', [p.id]),
    many('select scope, current, best from player_streaks where profile_id = $1', [p.id]),
    many('select a.id, a.name, a.description, a.threshold, pa.earned_at from player_achievements pa join achievements a on a.id = pa.achievement_id where pa.profile_id = $1 and a.is_active order by a.threshold', [p.id]),
    many('select platform, handle, url, is_verified, verification_code as code, verification_requested_at as requested from social_accounts where profile_id = $1 order by created_at', [p.id]),
  ]);
  const county = countyById(p.county_id);
  const points = { overall: stats.points, ...Object.fromEntries(cats.map((c) => [c.id, c.points])) };
  const have = earned(points, badges.map((b) => b.id));
  return {
    username: p.username, avatar: p.avatar, banner: p.banner, role: p.role_badge, earned: have,
    showcase: p.showcase.filter((x) => have.includes(x)), // a voided match can take a trophy away again
    county: county.name, countySlug: county.slug, since: p.created_at, indexable: p.allow_indexing,
    verified: social.some((s) => s.is_verified),
    social: p.show_social ? social.map((s) => ({ platform: s.platform, url: s.url, verified: s.is_verified })) : [],
    website: p.website_paid_at ? p.website : null,
    stats, categories: cats.map((c) => ({ ...c, ...rates(c) })), streaks, achievements: badges, _id: p.id, _social: social,
  };
}

export async function statsFor(id, countyId) {
  const s = await one(
    `select st.points, st.matches, st.wins, st.losses, st.draws, st.correct,
       (select 1 + count(*) from player_statistics x join profiles p on p.id = x.profile_id where p.status = 'active' and x.points > st.points)::int as national_rank,
       (select 1 + count(*) from player_statistics x join profiles p on p.id = x.profile_id where p.status = 'active' and p.county_id = $2 and x.points > st.points)::int as county_rank
     from player_statistics st where st.profile_id = $1`, [id, countyId]);
  if (!s) return { points: 0, matches: 0, wins: 0, losses: 0, draws: 0, correct: 0, winRate: 0, accuracy: 0, nationalRank: null, countyRank: null };
  const { national_rank, county_rank, ...r } = s;
  return { ...r, ...rates(r), nationalRank: r.matches ? national_rank : null, countyRank: r.matches ? county_rank : null };
}

export async function history(profileId, page = 1) {
  const rows = await many(
    `select m.id, m.category_id as category, m.difficulty, m.mode, m.status, m.created_at as at, me.outcome, me.answer_points as score, me.bonus_points as bonus,
       them.answer_points as their_score, op.username as opponent, op.status as op_status, them.county_id, s.slug, count(*) over ()::int as total
     from match_players me join matches m on m.id = me.match_id
     join match_players them on them.match_id = m.id and them.profile_id <> me.profile_id join profiles op on op.id = them.profile_id
     left join shareable_results s on s.match_id = m.id and s.profile_id = me.profile_id and s.kind = 'match'
     where me.profile_id = $1 and m.status in ('completed','abandoned','voided') order by me.created_at desc limit 10 offset $2`, [profileId, (page - 1) * 10]);
  return { total: rows[0]?.total ?? 0, page, size: 10, rows: rows.map(({ total, county_id, op_status, ...r }) => ({ ...r, opponent: op_status === 'deleted' ? null : r.opponent, theirCounty: countyById(county_id).name })) };
}

export async function dailyRanks() {
  await db.query('select private.snapshot_county_ranks()').catch((e) => console.error('rank snapshot failed:', e.message));
}
