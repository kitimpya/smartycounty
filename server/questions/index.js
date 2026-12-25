import { build, shuffle } from './kit.js';
import { mathSet, warmMath } from './math.js';
import { FACTS } from './facts.js';
import { WORDS } from './words.js';
import { QUESTIONS_PER_MATCH } from '../../shared/game.js';

export const GENERATORS = { general: WORDS, ...FACTS };
// How many of the five come from the question bank. The rest are generated.
const FROM_BANK = { general: 4, technology: 4, science: 4, geography: 4, football: 5, sports: 5, history: 5, funny: 5, flags: 1, shapes: 1, capitals: 2, math: 1 };
// Every match has one simple question to warm up. The other four are hard, whatever the level.
const LEVELS = {
  standard: { warm: 'easy', tough: 'hard', top: 'expert' }, // three hard and one expert
  advanced: { warm: 'medium', tough: 'expert', top: 'hard' }, // three expert and one hard
};
const ORDER = { easy: 0, medium: 0, hard: 1, expert: 2 };

export async function pickQuestions(db, { categoryId, difficulty, profileIds, config }) {
  // Questions neither player has seen lately come first, then the ones seen longest ago. A few of each difficulty.
  const { rows } = await db.query(
    `with seen as (
       select mq.question_id, max(m.created_at) as at
       from match_players mp join matches m on m.id = mp.match_id join match_questions mq on mq.match_id = m.id
       where mp.profile_id = any($2) and mq.question_id is not null and m.created_at > now() - make_interval(days => $4)
       group by 1),
     picked as (
       select q.*, row_number() over (partition by q.difficulty order by s.at asc nulls first, random()) as place
       from questions q left join seen s on s.question_id = q.id
       where q.category_id = $1 and q.is_active and (q.verification_status = 'verified' or ($3 and q.verification_status = 'pending')))
     select q.id, q.type, q.text, q.payload, q.difficulty, q.time_limit_seconds, a.options, a.correct_index, a.explanation
     from picked q join private.question_answers a on a.question_id = q.id where q.place <= $5 order by q.place`,
    [categoryId, profileIds, config.use_pending_questions !== false, config.repeat_window_days ?? 14, QUESTIONS_PER_MATCH],
  );
  const left = { easy: [], medium: [], hard: [], expert: [] };
  rows.forEach((q) => left[q.difficulty].push(q));
  const { warm, tough, top } = LEVELS[difficulty], makers = GENERATORS[categoryId], maths = categoryId === 'math';
  const chosen = [], take = (d, n) => chosen.push(...left[d].splice(0, n));
  let bank = FROM_BANK[categoryId];
  if (bank > 2) { take(warm, 1); take(top, 1); }
  take(tough, bank - chosen.length);
  // Too few of one kind: the nearest ones fill in.
  if (!makers && !maths) bank = QUESTIONS_PER_MATCH;
  for (const d of [tough, top, 'medium', 'easy']) if (chosen.length < bank) take(d, bank - chosen.length);
  if (!makers && !maths && chosen.length < bank) throw new Error(`not enough questions in ${categoryId}`);

  const set = chosen.map((q) => ({ at: ORDER[q.difficulty], ...build({
    questionId: q.id, type: q.type, text: q.text, payload: q.payload,
    answer: q.options[q.correct_index], wrong: q.options.filter((_, i) => i !== q.correct_index),
    explanation: q.explanation, seconds: q.time_limit_seconds,
  }) }));
  // Generated ones: a simple one if the bank gave none, and hard ones for the rest.
  if (maths) {
    set.push({ at: 0, ...warmMath(difficulty) });
    mathSet('advanced', QUESTIONS_PER_MATCH - set.length).forEach((q, i) => set.push({ at: 1 + i / 10, ...q }));
  } else if (makers) {
    const used = new Set(set.map((q) => q.fingerprint));
    const add = (list, at, until) => { for (let i = 0; set.length < until; i++) { const q = list[i % list.length](); if (!used.has(q.fingerprint)) { used.add(q.fingerprint); set.push({ at, ...q }); } } };
    if (!set.some((q) => q.at === 0)) add(shuffle(makers.standard), 0, set.length + 1);
    add(shuffle(makers.advanced), 1.5, QUESTIONS_PER_MATCH);
  }
  return shuffle(set).sort((a, b) => a.at - b.at).map(({ at, ...q }) => q); // the simple one first
}
