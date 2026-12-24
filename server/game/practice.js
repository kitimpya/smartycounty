// A practice match against the computer, for when nobody else is free. It is always shown as the computer,
// and nothing about it is saved: no points, streaks, history or leaderboards.
import { randomInt, randomUUID } from 'node:crypto';
import { Match, live } from './match.js';
import { sendTo } from './hub.js';
import { db, gameConfig } from '../db.js';
import { pickQuestions } from '../questions/index.js';
import { randomCharacter } from '../../shared/wardrobe.js';
import { POINTS } from '../../shared/game.js';

const NAMES = ['Wanjiku', 'Otieno', 'Kiprop', 'Mutua', 'Achieng', 'Barasa', 'Nyambura', 'Chebet', 'Kamau', 'Mwende', 'Omondi', 'Halima', 'Kipchumba', 'Nafula', 'Moraa', 'Juma', 'Lekishon', 'Wambui', 'Abdi', 'Kerubo', 'Mwangi', 'Zawadi', 'Ekai', 'Muthoni'];
const RIGHT = { standard: 0.62, advanced: 0.48 };

export class Practice extends Match {
  constructor({ player, categoryId, difficulty }) {
    const id = `computer-${randomUUID()}`;
    super({ players: [player, { profile: { id, username: NAMES[randomInt(NAMES.length)], county_id: null, avatar: randomCharacter() } }], categoryId, difficulty, mode: 'practice' });
    Object.assign(this.seats[1], { bot: true, ready: true });
  }
  async prepare() {
    const [me] = this.seats;
    try {
      this.questions = (await pickQuestions(db, { categoryId: this.categoryId, difficulty: this.difficulty, profileIds: [me.id], config: await gameConfig() })).map((q) => ({ ...q, id: randomUUID() }));
    } catch (e) {
      console.error('could not prepare a practice match:', e);
      this.release();
      this.tell({ t: 'cancelled', reason: 'We could not start that match. Try again.' });
      return;
    }
    this.id = randomUUID();
    live.set(this.id, this);
    this.state = 'matched';
    sendTo(me.id, this.intro(me.id));
    this.timer = setTimeout(() => this.cancel('You were not ready.'), 10000);
  }
  ask(index) {
    super.ask(index);
    const q = this.questions[index], right = Math.random() < RIGHT[this.difficulty];
    const choice = right ? q.correctIndex : (q.correctIndex + randomInt(1, 4)) % 4;
    clearTimeout(this.think);
    this.think = setTimeout(() => this.answer(this.seats[1].id, index, choice), Math.min(q.timeLimitMs - 1500, randomInt(2500, 9000)));
  }
  // Nothing goes to the database. Only the tally for the result screen is kept, in memory.
  async save(q, picks) { picks.forEach((p, i) => { const s = this.seats[i]; if (p.choice === null) s.missed = (s.missed || 0) + 1; else if (!p.correct) s.wrong = (s.wrong || 0) + 1; }); }
  async finish(abandoned = []) {
    if (['done', 'finished', 'finishing'].includes(this.state)) return;
    clearTimeout(this.timer); clearTimeout(this.think);
    this.seats.forEach((s) => clearTimeout(s.away));
    const [a, b] = this.seats, gone = abandoned.includes(a.id);
    const outcome = (s, o) => (gone ? (s === a ? 'loss' : 'win') : s.score > o.score ? 'win' : s.score < o.score ? 'loss' : !s.score || s.clock === o.clock ? 'draw' : s.clock < o.clock ? 'win' : 'loss');
    this.results = { slugs: {}, list: this.view().map((v, i) => {
      const s = this.seats[i], end = outcome(s, this.other(s)), bonus = { win: POINTS.win, draw: POINTS.draw, loss: 0 }[end];
      return { ...v, role: null, outcome: end, abandoned: gone && s === a, score: s.score, bonus, total: s.score + bonus, correct: s.correct, incorrect: s.wrong || 0, unanswered: s.missed || 0, streak: null, bestStreak: null, nationalRank: null, countyRank: null, achievements: [], trophies: [] };
    }) };
    this.state = 'finished';
    this.sendResult(a);
    this.timer = setTimeout(() => this.end(), 60000);
  }
  running() { return ['matched', 'countdown', 'question', 'reveal'].includes(this.state) && !this.seats[0].away; }
  stop() {
    clearTimeout(this.timer); clearTimeout(this.think);
    this.state = 'done';
    this.release();
  }
  async cancel(reason) {
    if (this.state === 'done') return;
    clearTimeout(this.timer); clearTimeout(this.think);
    this.seats.forEach((s) => clearTimeout(s.away));
    this.state = 'done';
    this.release();
    this.tell({ t: 'cancelled', reason });
  }
  // The computer always says yes.
  wantRematch(id, start) {
    if (this.state !== 'finished') return sendTo(id, { t: 'rematch_off' });
    this.end(false);
    return start(this);
  }
}
