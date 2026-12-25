// The daily quiz: five questions a day, the same for all of Kenya, one try each. All timing and marking happens here.
import { randomUUID } from 'node:crypto';
import { db, one, many, tx, gameConfig } from './db.js';
import { pickQuestions } from './questions/index.js';
import { countyById } from '../shared/counties.js';
import { POINTS } from '../shared/game.js';
import { runOf, shift } from '../shared/streak.js';

const TZ = "(now() at time zone 'Africa/Nairobi')::date", GRACE = 1500, TOTAL = 5;
const today = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10); // Kenya is always three hours ahead

const ready = new Map(); // day -> questions
async function quiz(day) {
  if (ready.has(day)) return ready.get(day);
  let row = await one('select questions from private.daily_quizzes where day = $1', [day]);
  if (!row) {
    const config = await gameConfig(), n = Math.floor(Date.parse(day) / 86400000), odd = n % 2, set = [];
    for (const [i, categoryId] of [['general', 'history', 'funny'][n % 3], ['flags', 'capitals', 'shapes', 'geography'][n % 4], ['science', 'technology'][odd], ['football', 'sports', 'football'][n % 3], 'math'].entries()) {
      const list = await pickQuestions(db, { categoryId, difficulty: 'standard', profileIds: [], config });
      set.push({ ...list[Math.min(i, list.length - 1)], id: randomUUID(), category: categoryId }); // a little harder each time
    }
    await db.query('insert into private.daily_quizzes (day, questions) values ($1,$2) on conflict do nothing', [day, JSON.stringify(set)]);
    row = await one('select questions from private.daily_quizzes where day = $1', [day]);
  }
  ready.clear();
  ready.set(day, row.questions);
  return row.questions;
}

export async function streakOf(profileId, day) {
  const rows = await many(
    `select day::text as d from daily_plays where profile_id = $1 and finished_at is not null
     union select (m.created_at at time zone 'Africa/Nairobi')::date::text from match_players mp join matches m on m.id = mp.match_id where mp.profile_id = $1 and m.status in ('completed','abandoned') and not mp.abandoned`, [profileId]);
  return runOf(rows.map((r) => r.d), day ?? today());
}

const board = `select p.username, p.avatar, d.county_id, d.score, d.ms, rank() over (order by d.score desc, d.ms)::int as rank, d.profile_id
  from daily_plays d join profiles p on p.id = d.profile_id where d.day = $1 and d.finished_at is not null and p.status = 'active'`;

export async function dailyFor(profile) {
  const day = today();
  const [top, sum, mine, streak, goals, place] = await Promise.all([
    many(`${board} order by rank, p.username limit 10`, [day]),
    one("select count(*)::int as players, coalesce(round(avg(score), 1), 0)::float as average from daily_plays where day = $1 and finished_at is not null", [day]),
    profile && one('select position, marks, score, ms, finished_at is not null as done from daily_plays where day = $1 and profile_id = $2', [day, profile.id]),
    profile && streakOf(profile.id, day),
    profile && one(`select count(*) filter (where outcome = 'win')::int as wins, coalesce(sum(correct), 0)::int as correct from scoring_events
      where profile_id = $1 and not is_voided and created_at >= ${TZ}::timestamp at time zone 'Africa/Nairobi'`, [profile.id]),
    profile && one(`select rank from (${board}) x where profile_id = $2`, [day, profile.id]),
  ]);
  const right = (goals?.correct ?? 0) + [...(mine?.marks ?? '')].filter((x) => x === 'g').length;
  return {
    day, endsAt: Date.parse(`${shift(day, 1)}T00:00:00+03:00`), ...sum,
    state: mine?.done ? 'done' : mine?.position || mine?.marks ? 'started' : 'new',
    mine: mine?.done ? { marks: mine.marks, score: mine.score, ms: mine.ms, rank: place?.rank ?? null } : null,
    streak: streak ?? { days: 0, today: false },
    goals: [
      { id: 'quiz', name: "Finish today's quiz", have: mine?.done ? 1 : 0, need: 1 },
      { id: 'correct', name: 'Get 10 answers right', have: Math.min(10, right), need: 10 },
      { id: 'wins', name: 'Win 3 ranked matches', have: Math.min(3, goals?.wins ?? 0), need: 3 },
    ],
    top: top.map(({ profile_id, county_id, ...r }) => ({ ...r, county: countyById(county_id).name, you: profile_id === profile?.id })),
  };
}

const hold = (c, day, id) => c.query('select position, marks, score, ms, finished_at, extract(epoch from asked_at) * 1000 as asked from daily_plays where day = $1 and profile_id = $2 for update', [day, id]).then((r) => r.rows[0]);
async function mark(c, day, id, row, sign, ms) {
  const position = row.position + 1;
  await c.query(`update daily_plays set position = $3::smallint, marks = marks || $4::text, score = score + $5::smallint, ms = ms + $6::int, asked_at = null, finished_at = case when $3::smallint = ${TOTAL} then now() end where day = $1 and profile_id = $2`,
    [day, id, position, sign, sign === 'g' ? POINTS.correct : 0, Math.round(ms)]);
  return position;
}

// The question to answer now. Closing the page does not stop the clock or give a second look.
export async function nextQuestion(profile) {
  const day = today(), set = await quiz(day);
  return tx(async (c) => {
    await c.query('insert into daily_plays (day, profile_id, county_id) values ($1,$2,$3) on conflict do nothing', [day, profile.id, profile.county_id]);
    let row = await hold(c, day, profile.id);
    if (row.asked && Date.now() - row.asked > set[row.position].timeLimitMs) {
      await mark(c, day, profile.id, row, '-', set[row.position].timeLimitMs);
      row = await hold(c, day, profile.id);
    }
    if (row.position >= TOTAL) return { done: true };
    const asked = row.asked ? Number(row.asked) : Date.now();
    if (!row.asked) await c.query('update daily_plays set asked_at = to_timestamp($3 / 1000.0) where day = $1 and profile_id = $2', [day, profile.id, asked]);
    const q = set[row.position];
    return { index: row.position, total: TOTAL, category: q.category, type: q.type, text: q.text, payload: q.payload, options: q.options, limit: q.timeLimitMs, left: Math.max(0, q.timeLimitMs - (Date.now() - asked)), marks: row.marks, score: row.score };
  });
}
export async function answerQuestion(profile, index, choice) {
  const day = today(), set = await quiz(day);
  return tx(async (c) => {
    const row = await hold(c, day, profile.id);
    if (!row?.asked || row.position !== index) return null;
    const q = set[index], ms = Math.min(Date.now() - row.asked, q.timeLimitMs), late = Date.now() - row.asked > q.timeLimitMs + GRACE;
    const sign = late || choice === null ? '-' : choice === q.correctIndex ? 'g' : 'r';
    const position = await mark(c, day, profile.id, row, sign, sign === '-' ? q.timeLimitMs : ms);
    return { correct: q.correctIndex, mark: sign, explanation: q.explanation, score: row.score + (sign === 'g' ? POINTS.correct : 0), done: position >= TOTAL };
  });
}
