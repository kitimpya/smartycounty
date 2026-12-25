// One battle, from "found" to "finished". The server owns the clock, the answers and the score.
import { nightAt, isOn } from '../../shared/night.js';
import { db, one, many, tx, gameConfig } from '../db.js';
import { sendTo, players } from './hub.js';
import { pickQuestions } from '../questions/index.js';
import { countyById } from '../../shared/counties.js';
import { COMPUTER, POINTS, COUNTDOWN_MS, RECONNECT_MS, QUESTIONS_PER_MATCH } from '../../shared/game.js';
import { TIERS, need } from '../../shared/showcase.js';
import { matchFinished } from '../rankings.js';
import { createMatchShares } from '../share.js';

const READY_MS = 10000, LEAD_MS = 600, GO_MS = 700, REVEAL_MS = 2600, GRACE_MS = 350, REMATCH_MS = 60000;

export const live = new Map();       // match id -> Match
export const byPlayer = new Map();   // profile id -> Match

export class Match {
  constructor({ players: pair, categoryId, difficulty, mode, onUnready }) {
    this.mode = mode;
    this.categoryId = categoryId;
    this.difficulty = difficulty;
    this.onUnready = onUnready;
    this.state = 'preparing';
    this.index = -1;
    this.seats = pair.map((p) => ({
      id: p.profile.id, username: p.profile.username, countyId: p.profile.county_id, avatar: p.profile.avatar, ip: p.ip, device: p.device,
      score: 0, correct: 0, ready: false, choice: null, ms: null, times: [], away: null, gone: false, rematch: false,
    }));
    this.seats.forEach((s) => byPlayer.set(s.id, this));
    this.createdAt = Date.now();
  }

  seat(id) { return this.seats.find((s) => s.id === id); }
  other(seat) { return this.seats.find((s) => s !== seat); }
  tell(msg) { this.seats.forEach((s) => sendTo(s.id, msg)); }
  view() {
    return this.seats.map((s) => ({ id: s.id, username: s.username, avatar: s.avatar, county: s.bot ? COMPUTER : countyById(s.countyId).name, bot: !!s.bot, score: s.score, away: !!s.away }));
  }
  intro(id) {
    return { t: 'matched', matchId: this.id ?? null, mode: this.mode, category: this.categoryId, difficulty: this.difficulty, double: !!this.double, players: this.view(), you: this.seats.findIndex((s) => s.id === id) };
  }

  async prepare() {
    try {
      const cfg = await gameConfig();
      this.double = this.mode === 'ranked' && isOn(nightAt(cfg));
      this.questions = await pickQuestions(db, { categoryId: this.categoryId, difficulty: this.difficulty, profileIds: this.seats.map((s) => s.id), config: cfg });
      await tx(async (c) => {
        this.id = (await c.query('insert into matches (category_id, difficulty, mode, multiplier) values ($1,$2,$3,$4) returning id', [this.categoryId, this.difficulty, this.mode, this.double ? 2 : 1])).rows[0].id;
        await c.query('insert into match_players (match_id, profile_id, seat, county_id) values ($1,$2,0,$3),($1,$4,1,$5)',
          [this.id, this.seats[0].id, this.seats[0].countyId, this.seats[1].id, this.seats[1].countyId]);
        const { rows } = await c.query(
          `insert into match_questions (match_id, position, question_id, fingerprint, type, text, payload, options, correct_index, explanation, time_limit_ms)
           select $1, (q->>'position')::smallint, (q->>'questionId')::uuid, q->>'fingerprint', q->>'type', q->>'text', nullif(q->'payload', 'null'),
             array(select jsonb_array_elements_text(q->'options')), (q->>'correctIndex')::smallint, q->>'explanation', (q->>'timeLimitMs')::int
           from jsonb_array_elements($2::jsonb) q returning id, position`,
          [this.id, JSON.stringify(this.questions.map((q, position) => ({ ...q, position })))]);
        rows.forEach((r) => { this.questions[r.position].id = r.id; });
      });
    } catch (e) {
      console.error('could not prepare match:', e);
      this.release();
      this.tell({ t: 'cancelled', reason: 'We could not start that match. Try again.' });
      return;
    }
    live.set(this.id, this);
    this.state = 'matched';
    this.seats.forEach((s) => sendTo(s.id, this.intro(s.id)));
    this.timer = setTimeout(() => this.notReady(), READY_MS);
  }

  ready(id) {
    if (this.state !== 'matched') return;
    this.seat(id).ready = true;
    if (this.seats.every((s) => s.ready)) this.countdown();
  }

  async notReady() {
    if (this.state !== 'matched') return;
    await this.cancel('The other player was not ready.');
    this.onUnready?.(this.seats.filter((s) => s.ready).map((s) => s.id));
  }

  countdown() {
    clearTimeout(this.timer);
    this.state = 'countdown';
    this.startAt = Date.now() + LEAD_MS + COUNTDOWN_MS; // "0" lands here on both screens
    this.tell({ t: 'countdown', startAt: this.startAt });
    if (this.mode !== 'practice') db.query('update matches set started_at = to_timestamp($2 / 1000.0) where id = $1', [this.id, this.startAt]).catch(() => {});
    this.timer = setTimeout(() => this.ask(0), this.startAt + GO_MS - Date.now());
    this.seats.forEach((s) => { if (!s.bot && !players.has(s.id)) this.left(s.id); }); // dropped out just after saying ready
  }

  question() {
    const q = this.questions[this.index];
    return { t: 'question', index: this.index, total: QUESTIONS_PER_MATCH, id: q.id, type: q.type, text: q.text, payload: q.payload, options: q.options, opensAt: this.opensAt, closesAt: this.closesAt };
  }

  ask(index) {
    if (this.state === 'done') return;
    this.state = 'question';
    this.index = index;
    this.opensAt = Date.now();
    this.closesAt = this.opensAt + this.questions[index].timeLimitMs;
    this.seats.forEach((s) => { s.choice = null; s.ms = null; });
    this.tell(this.question());
    this.timer = setTimeout(() => this.close(), this.closesAt + GRACE_MS - Date.now());
  }

  answer(id, index, choice) {
    const s = this.seat(id);
    if (this.state !== 'question' || index !== this.index || s.choice !== null) return;
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) return;
    s.choice = choice;
    s.ms = Date.now() - this.opensAt;
    sendTo(id, { t: 'locked', index, choice });
    sendTo(this.other(s).id, { t: 'opponent_answered', index });
    if (this.seats.every((x) => x.choice !== null)) this.close();
  }

  async close() {
    if (this.state !== 'question') return;
    clearTimeout(this.timer);
    this.state = 'reveal';
    const q = this.questions[this.index];
    const picks = this.seats.map((s) => {
      const right = s.choice === q.correctIndex;
      s.clock = (s.clock || 0) + (s.ms ?? q.timeLimitMs);
      if (right) { s.score += POINTS.correct; s.correct++; s.times.push(s.ms); }
      return { choice: s.choice, correct: right, points: right ? POINTS.correct : 0 };
    });
    this.reveal = { t: 'reveal', index: this.index, correct: q.correctIndex, explanation: q.explanation, picks, scores: this.seats.map((s) => s.score) };
    this.tell(this.reveal);
    this.saved = this.save(q, picks);
    const last = this.index === QUESTIONS_PER_MATCH - 1;
    this.timer = setTimeout(async () => {
      await this.saved;
      if (this.state !== 'reveal') return;
      if (last) this.finish(); else this.ask(this.index + 1);
    }, REVEAL_MS);
  }

  async save(q, picks) {
    const run = () => db.query(
      `insert into match_answers (match_question_id, profile_id, selected_index, is_correct, response_ms)
       values ($1,$2,$3,$4,$5),($1,$6,$7,$8,$9) on conflict do nothing`,
      [q.id, ...this.seats.flatMap((s, i) => [s.id, picks[i].choice, picks[i].correct, s.ms])]);
    for (let n = 0; ; n++) {
      try { return await run(); } catch (e) {
        if (n === 3) { console.error(`answers for match ${this.id} were not saved:`, e.message); return; }
        await new Promise((r) => setTimeout(r, 300 * 2 ** n));
      }
    }
  }

  // --- connections ---
  left(id) {
    const s = this.seat(id);
    if (['done', 'finished'].includes(this.state) || s.away) return;
    if (this.state === 'preparing' || this.state === 'matched') return; // the ready check deals with it
    s.away = setTimeout(() => this.abandon(), RECONNECT_MS);
    sendTo(this.other(s).id, { t: 'opponent_away', until: Date.now() + RECONNECT_MS });
  }

  returned(id) {
    const s = this.seat(id);
    clearTimeout(s.away);
    if (s.away) sendTo(this.other(s).id, { t: 'opponent_back' });
    s.away = null;
    if (['preparing', 'finishing', 'done'].includes(this.state)) return;
    if (this.state === 'finished') return this.sendResult(s);
    sendTo(id, this.intro(id));
    if (this.state === 'countdown') sendTo(id, { t: 'countdown', startAt: this.startAt });
    if (this.state === 'question') {
      sendTo(id, { ...this.question(), resumed: true });
      if (s.choice !== null) sendTo(id, { t: 'locked', index: this.index, choice: s.choice });
    }
    if (this.state === 'reveal') { sendTo(id, { ...this.question(), resumed: true }); sendTo(id, this.reveal); }
  }

  quit(id) {
    const s = this.seat(id);
    if (this.state === 'matched') { this.cancel('The other player left.'); return; }
    if (!['countdown', 'question', 'reveal'].includes(this.state)) return;
    clearTimeout(s.away);
    s.gone = true;
    this.finish([id]);
  }

  abandon() {
    const now = this.seats.filter((s) => s.away);
    if (!now.length || !['countdown', 'question', 'reveal'].includes(this.state)) return;
    this.finish(now.map((s) => s.id));
  }

  // --- endings ---
  async finish(abandoned = []) {
    if (['done', 'finished', 'finishing'].includes(this.state)) return;
    clearTimeout(this.timer);
    this.seats.forEach((s) => clearTimeout(s.away));
    const answered = this.state === 'reveal' ? this.index + 1 : this.index;
    // Someone left before a single question was completed: the match never properly started.
    if (abandoned.length && answered < 1) return this.cancel('The other player left before the first question.');
    // Winning by walkover needs at least one real answer, so idle accounts cannot collect bonuses.
    this.state = 'finishing';
    await this.saved;
    if (abandoned.length === 1) {
      const stay = this.seats.find((s) => s.id !== abandoned[0]);
      const played = await one('select 1 from match_answers a join match_questions q on q.id = a.match_question_id where q.match_id = $1 and a.profile_id = $2 and a.selected_index is not null limit 1', [this.id, stay.id]).catch(() => true);
      if (!played) return this.cancel('Neither player finished the match.');
    }
    try {
      await db.query('select private.finalize_match($1, $2::uuid[], $3::text[])', [this.id, abandoned, this.flags()]);
      this.results = await this.buildResults(abandoned);
    } catch (e) {
      console.error(`could not finalise match ${this.id}:`, e);
      this.state = 'done';
      this.release();
      this.tell({ t: 'cancelled', reason: 'We could not save that match, so no points were counted. Sorry about that.' });
      return;
    }
    this.state = 'finished';
    this.seats.forEach((s) => this.sendResult(s));
    if (this.mode === 'ranked') matchFinished();
    this.timer = setTimeout(() => this.end(), REMATCH_MS);
  }

  flags() {
    const flags = [];
    for (const s of this.seats) {
      const avg = s.times.reduce((a, b) => a + b, 0) / s.times.length;
      if (s.times.length >= 4 && avg < 900) flags.push('very_fast_answers');
      if (s.times.length === 5 && Math.max(...s.times) - Math.min(...s.times) < 120) flags.push('machine_like_timing');
    }
    if (this.seats[0].ip === this.seats[1].ip && this.seats[0].device === this.seats[1].device) flags.push('same_network_and_device');
    return this.mode === 'ranked' ? [...new Set(flags)] : [];
  }

  async buildResults(abandoned) {
    const rows = await many(
      `select mp.profile_id as id, p.username, p.avatar, p.role_badge, mp.county_id, mp.answer_points, mp.bonus_points, mp.correct, mp.incorrect, mp.unanswered,
         mp.outcome, mp.streak_after, mp.best_streak_after, st.points as all_points, pc.points as cat_points,
         (select 1 + count(*) from player_statistics x where x.points > st.points) as national_rank,
         (select 1 + count(*) from county_statistics x where x.points > cs.points) as county_rank,
         (select coalesce(json_agg(json_build_object('id', a.id, 'name', a.name) order by a.threshold), '[]') from player_achievements pa join achievements a on a.id = pa.achievement_id
           where pa.match_id = mp.match_id and pa.profile_id = mp.profile_id) as achievements
       from match_players mp join profiles p on p.id = mp.profile_id join county_statistics cs on cs.county_id = mp.county_id
       left join player_statistics st on st.profile_id = mp.profile_id
       left join player_category_statistics pc on pc.profile_id = mp.profile_id and pc.category_id = $2
       where mp.match_id = $1 order by mp.seat`, [this.id, this.categoryId]);
    const ranked = this.mode === 'ranked', times = this.double ? 2 : 1;
    const list = rows.map((r) => ({
      id: r.id, username: r.username, avatar: r.avatar, role: r.role_badge, county: countyById(r.county_id).name, outcome: r.outcome, abandoned: abandoned.includes(r.id),
      score: r.answer_points, bonus: r.bonus_points, total: (r.answer_points + r.bonus_points) * times,
      correct: r.correct, incorrect: r.incorrect, unanswered: r.unanswered,
      streak: r.streak_after, bestStreak: r.best_streak_after,
      nationalRank: ranked ? r.national_rank : null, countyRank: ranked ? r.county_rank : null, achievements: r.achievements,
      points: ranked ? { overall: r.all_points, category: r.cat_points } : null,
      trophies: ranked ? [['overall', r.all_points], [this.categoryId, r.cat_points]].flatMap(([scope, now]) => TIERS.filter((t) => now >= need(scope, t) && now - (r.answer_points + r.bonus_points) * times < need(scope, t)).map((t) => `trophy/${scope}-${t}`)) : [],
    }));
    const slugs = await createMatchShares(this, list);
    // How far each county is behind the one above it.
    if (ranked) for (const p of list) {
      p.chase = await one(`select c.name, x.points - me.points as gap from county_statistics me join counties mine on mine.id = me.county_id join county_statistics x on x.points > me.points join counties c on c.id = x.county_id
        where mine.name = $1 order by x.points limit 1`, [p.county]).catch(() => null);
    }
    return { list, slugs };
  }

  sendResult(s) {
    const i = this.seats.indexOf(s);
    sendTo(s.id, { t: 'result', matchId: this.id, mode: this.mode, category: this.categoryId, difficulty: this.difficulty, double: !!this.double, you: i, players: this.results.list, slug: this.results.slugs[s.id], canRematch: !s.gone && !this.other(s).gone });
  }

  async cancel(reason) {
    if (this.state === 'done') return;
    clearTimeout(this.timer);
    this.seats.forEach((s) => clearTimeout(s.away));
    this.state = 'done';
    this.release();
    this.tell({ t: 'cancelled', reason });
    if (this.id) await db.query("update matches set status = 'cancelled', finalized_at = now() where id = $1 and status = 'active'", [this.id]).catch(() => {});
  }

  wantRematch(id, start) {
    if (this.state !== 'finished') return sendTo(id, { t: 'rematch_off' });
    const s = this.seat(id), o = this.other(s);
    if (!players.has(o.id) || byPlayer.get(o.id) !== this) return sendTo(id, { t: 'rematch_off' });
    s.rematch = true;
    if (o.rematch) {
      this.end(false);
      start(this.seats.map((x) => players.get(x.id)), this);
    } else {
      sendTo(o.id, { t: 'rematch_asked', username: s.username });
      sendTo(id, { t: 'rematch_waiting' });
    }
  }

  // The player moved on, so their old opponent can no longer ask for a rematch.
  moveOn(id) {
    if (this.state !== 'finished') return false;
    byPlayer.delete(id);
    sendTo(this.other(this.seat(id)).id, { t: 'rematch_off' });
    return true;
  }

  end(tell = true) {
    clearTimeout(this.timer);
    if (tell) this.seats.forEach((s) => { if (byPlayer.get(s.id) === this) sendTo(s.id, { t: 'rematch_off' }); });
    this.state = 'done';
    this.release();
  }
  release() {
    if (this.id) live.delete(this.id);
    this.seats.forEach((s) => { if (byPlayer.get(s.id) === this) byPlayer.delete(s.id); });
  }
}
