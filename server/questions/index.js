import { build, shuffle } from './kit.js';
import { mathSet, warmMath } from './math.js';
import { ENGINE, WARM, fresh } from './engine.js';
import { QUESTIONS_PER_MATCH } from '../../shared/game.js';

export { ENGINE };
// Every match opens with a warm-up. Then one hard one from the question bank and three the engine makes on the spot.
const LEVELS = {
  standard: { warm: 'medium', expert: 0.6 },
  advanced: { warm: 'hard', expert: 1 },
};
const NEVER_WITHIN = 10; // matches before a player may meet the same question again

/* What each player met lately. Matches against the computer are not saved anywhere else, so this list covers them too. */
const met = new Map(); // profile id -> the last matches, newest first: [{ ids, facts }]
function remember(profileIds, set) {
  for (const id of profileIds) {
    const list = met.get(id) ?? [];
    met.delete(id);
    met.set(id, [{ ids: set.map((q) => q.questionId).filter(Boolean), facts: set.map((q) => q.fingerprint) }, ...list].slice(0, 30));
  }
  while (met.size > 5000) met.delete(met.keys().next().value);
}

export async function pickQuestions(db, { categoryId, difficulty, profileIds, config }) {
  const memory = profileIds.map((id) => met.get(id) ?? []);
  const [{ rows }, { rows: before }] = await Promise.all([
    // From the bank: ones neither player has seen first, then the ones seen longest ago.
    db.query(
      `with seen as (
         select mq.question_id, max(m.created_at) as at
         from match_players mp join matches m on m.id = mp.match_id join match_questions mq on mq.match_id = m.id
         where mp.profile_id = any($2) and mq.question_id is not null and m.created_at > now() - make_interval(days => $4)
         group by 1),
       picked as (
         select q.*, row_number() over (partition by q.difficulty order by q.id = any($6::uuid[]), s.at asc nulls first, random()) as place
         from questions q left join seen s on s.question_id = q.id
         where q.category_id = $1 and q.is_active and (q.verification_status = 'verified' or ($3 and q.verification_status = 'pending')))
       select q.id, q.type, q.text, q.payload, q.difficulty, q.time_limit_seconds, a.options, a.correct_index, a.explanation
       from picked q join private.question_answers a on a.question_id = q.id where q.place <= $5 order by q.place`,
      [categoryId, profileIds, config.use_pending_questions !== false, config.repeat_window_days ?? 14, QUESTIONS_PER_MATCH, memory.flatMap((list) => list.flatMap((m) => m.ids))]),
    // Everything each player met in their last thirty saved matches.
    db.query(
      `select mq.fingerprint, mq.question_id, x.place from unnest($1::uuid[]) as p(id)
       cross join lateral (select mp.match_id, row_number() over (order by mp.created_at desc) as place from match_players mp where mp.profile_id = p.id order by mp.created_at desc limit 30) x
       join match_questions mq on mq.match_id = x.match_id`, [profileIds]),
  ]);
  const long = new Set(before.map((r) => r.fingerprint)), short = new Set(before.filter((r) => r.place <= NEVER_WITHIN).map((r) => r.fingerprint));
  for (const list of memory) list.forEach((m, i) => m.facts.forEach((f) => { long.add(f); if (i < NEVER_WITHIN) short.add(f); }));

  const recent = new Set([...before.filter((r) => r.place <= NEVER_WITHIN).map((r) => r.question_id), ...memory.flatMap((list) => list.slice(0, NEVER_WITHIN).flatMap((m) => m.ids))]);

  const left = { easy: [], medium: [], hard: [], expert: [] };
  rows.forEach((q) => { if (!recent.has(q.id)) left[q.difficulty].push(q); });
  const { warm, expert } = LEVELS[difficulty], tough = Math.random() < expert ? ['expert', 'hard'] : ['hard', 'expert'], set = [];
  const bank = (at, ...wanted) => {
    const q = wanted.map((d) => left[d]).find((list) => list.length)?.shift();
    if (q) set.push({ at, ...build({ questionId: q.id, type: q.type, text: q.text, payload: q.payload, answer: q.options[q.correct_index], wrong: q.options.filter((_, i) => i !== q.correct_index), explanation: q.explanation, seconds: q.time_limit_seconds }) });
  };
  const engine = (at, list) => { const q = fresh(categoryId, long, short, list); if (!q) throw new Error(`no question for ${categoryId}`); long.add(q.fingerprint); short.add(q.fingerprint); set.push({ at, ...q }); };

  const unseen = (at, make) => { let q; for (let i = 0; i < 50; i++) { q = make(); if (!short.has(q.fingerprint)) break; } short.add(q.fingerprint); long.add(q.fingerprint); set.push({ at, ...q }); };

  if (categoryId === 'math') {
    unseen(0, () => warmMath(difficulty === 'standard' ? 'advanced' : 'hard'));
    bank(1, ...tough);
    unseen(2, () => mathSet('advanced', 1)[0]);
  } else if (WARM[categoryId]) {
    if (difficulty === 'standard') engine(0, WARM[categoryId]);
    if (Math.random() < 0.5) bank(1, ...tough);
  } else {
    bank(0, warm, 'hard', 'medium', 'easy');
    bank(2, ...tough);
  }
  while (set.length < QUESTIONS_PER_MATCH) engine(set.some((q) => q.at === 0) || difficulty === 'advanced' ? 1.5 : 0);
  const out = shuffle(set).sort((a, b) => a.at - b.at).map(({ at, ...q }) => q); // the warm-up first
  remember(profileIds, out);
  return out;
}
