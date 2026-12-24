// Public, unguessable links that prove a result. The numbers are copied from the database, never from the browser.
import { randomBytes } from 'node:crypto';
import { db, one } from './db.js';
import { publicProfile } from './rankings.js';
import { categoryById } from '../shared/game.js';

const slug = () => randomBytes(9).toString('base64url').replace(/[-_]/g, 'k');

export async function createMatchShares(match, list) {
  const out = {};
  for (const p of list) {
    out[p.id] = slug();
    const rival = list.find((x) => x !== p);
    const { id, ...me } = p;
    await db.query('insert into shareable_results (slug, kind, profile_id, match_id, data) values ($1,$2,$3,$4,$5)', [out[p.id], 'match', p.id, match.id, JSON.stringify({
      ...me, mode: match.mode, category: match.categoryId, difficulty: match.difficulty,
      rival: { username: rival.username, avatar: rival.avatar, county: rival.county, score: rival.score },
    })]);
  }
  return out;
}

export const SHARE_KINDS = ['streak', 'category-streak', 'national-rank', 'county-rank', 'stats', 'category-rank'];

export async function createShare(profile, kind, category) {
  const p = await publicProfile(profile.username);
  if (!p) return null;
  const { stats } = p;
  const streak = (scope) => p.streaks.find((s) => s.scope === scope) ?? { current: 0, best: 0 };
  const base = { username: p.username, county: p.county, avatar: p.avatar, role: p.role, showcase: p.showcase };
  let data;
  if (kind === 'streak') data = { ...base, streak: streak('overall').current, bestStreak: streak('overall').best, wins: stats.wins, matches: stats.matches };
  else if (kind === 'category-streak') data = { ...base, category, streak: streak(category).current, bestStreak: streak(category).best };
  else if (kind === 'national-rank') data = { ...base, nationalRank: stats.nationalRank, points: stats.points, wins: stats.wins };
  else if (kind === 'county-rank') data = { ...base, countyRank: stats.countyRank, points: stats.points, wins: stats.wins };
  else if (kind === 'stats') data = { ...base, ...stats, bestStreak: streak('overall').best };
  else {
    const c = p.categories.find((x) => x.id === category);
    const r = c && await one(`select 1 + count(*)::int as rank from player_category_statistics x join profiles p on p.id = x.profile_id where p.status = 'active' and x.category_id = $1 and x.points > $2`, [category, c.points]);
    data = { ...base, category, categoryRank: r?.rank ?? null, points: c?.points ?? 0, wins: c?.wins ?? 0, accuracy: c?.accuracy ?? 0 };
  }
  const id = slug();
  await db.query('insert into shareable_results (slug, kind, profile_id, data) values ($1,$2,$3,$4)', [id, kind, p._id, JSON.stringify(data)]);
  return { slug: id, kind, data };
}

export async function getShare(id) {
  if (!/^[A-Za-z0-9]{8,20}$/.test(id)) return null;
  return one(`select s.slug, s.kind, s.data, s.created_at as at, m.status = 'voided' as voided
    from shareable_results s join profiles p on p.id = s.profile_id left join matches m on m.id = s.match_id
    where s.slug = $1 and p.status = 'active'`, [id]);
}

export function headline({ kind, data: d }) {
  const cat = d.category && categoryById(d.category).name;
  const n = (x) => Number(x ?? 0).toLocaleString('en-GB');
  const wins = (x) => `${n(x)} win${x === 1 ? '' : 's'}`;
  switch (kind) {
    case 'match': return d.outcome === 'win' ? `${d.username} beat ${d.rival.username} ${d.score}–${d.rival.score}`
      : d.outcome === 'draw' ? `${d.username} drew ${d.score}–${d.rival.score} with ${d.rival.username}`
        : `${d.username} played ${d.rival.username} and finished ${d.score}–${d.rival.score}`;
    case 'streak': return `${d.username} is on a streak of ${wins(d.streak)}`;
    case 'category-streak': return `${d.username} is on a ${cat} streak of ${wins(d.streak)}`;
    case 'national-rank': return d.nationalRank ? `${d.username} is number ${n(d.nationalRank)} in Kenya` : `${d.username} is playing for ${d.county}`;
    case 'county-rank': return d.countyRank ? `${d.username} is number ${n(d.countyRank)} in ${d.county}` : `${d.username} is playing for ${d.county}`;
    case 'category-rank': return d.categoryRank ? `${d.username} is number ${n(d.categoryRank)} in Kenya for ${cat}` : `${d.username} plays ${cat} for ${d.county}`;
    default: return `${d.username} has ${n(d.points)} points for ${d.county}`;
  }
}
