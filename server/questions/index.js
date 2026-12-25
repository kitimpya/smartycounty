import { build, shuffle } from './kit.js';
import { mathSet } from './math.js';
import { FACTS } from './facts.js';
import { WORDS } from './words.js';
import { QUESTIONS_PER_MATCH } from '../../shared/game.js';

export const GENERATORS = { general: WORDS, ...FACTS };
// How many of the five come from the question bank. The rest are generated.
const FROM_BANK = { general: 3, technology: 3, science: 3, geography: 3, football: 4, sports: 5, history: 5, funny: 5, flags: 1, shapes: 1, capitals: 2, math: 1 };
const HARD = { easy: 0, medium: 1, hard: 0, expert: 1 };
const LEVELS = { standard: ['easy', 'medium'], advanced: ['hard', 'expert'] };

export async function pickQuestions(db, { categoryId, difficulty, profileIds, config }) {
  // Questions neither player has seen lately come first, then the ones seen longest ago.
  const { rows } = await db.query(
    `with seen as (
       select mq.question_id, max(m.created_at) as at
       from match_players mp join matches m on m.id = mp.match_id join match_questions mq on mq.match_id = m.id
       where mp.profile_id = any($3) and mq.question_id is not null and m.created_at > now() - make_interval(days => $5)
       group by 1)
     select q.id, q.type, q.text, q.payload, q.difficulty, q.time_limit_seconds, a.options, a.correct_index, a.explanation
     from questions q join private.question_answers a on a.question_id = q.id left join seen s on s.question_id = q.id
     where q.category_id = $1 and q.difficulty = any($2) and q.is_active
       and (q.verification_status = 'verified' or ($4 and q.verification_status = 'pending'))
     order by s.at asc nulls first, random() limit $6`,
    [categoryId, LEVELS[difficulty], profileIds, config.use_pending_questions !== false, config.repeat_window_days ?? 14, FROM_BANK[categoryId]],
  );
  const set = rows.map((q) => ({ hard: HARD[q.difficulty], ...build({
    questionId: q.id, type: q.type, text: q.text, payload: q.payload,
    answer: q.options[q.correct_index], wrong: q.options.filter((_, i) => i !== q.correct_index),
    explanation: q.explanation, seconds: q.time_limit_seconds,
  }) }));
  // Mathematics keeps its own order. A written puzzle opens the set when there is one.
  if (categoryId === 'math') return [...set.map(({ hard, ...q }) => q), ...mathSet(difficulty, QUESTIONS_PER_MATCH - set.length)];
  const used = new Set(set.map((q) => q.fingerprint));
  const makers = shuffle(GENERATORS[categoryId]?.[difficulty] ?? []);
  if (!makers.length && set.length < QUESTIONS_PER_MATCH) throw new Error(`not enough ${difficulty} questions in ${categoryId}`);
  for (let i = 0; set.length < QUESTIONS_PER_MATCH; i++) {
    const q = makers[i % makers.length]();
    if (used.has(q.fingerprint)) continue;
    used.add(q.fingerprint);
    set.push({ hard: 0.5, ...q });
  }
  return shuffle(set).sort((a, b) => a.hard - b.hard).map(({ hard, ...q }) => q); // easy ones first
}
