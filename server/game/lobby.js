// Matchmaking, friend rooms, rematches and quick reactions.
import { db, one, gameConfig } from '../db.js';
import { allow } from '../auth.js';
import { on, onPresence, players, send, sendTo } from './hub.js';
import { Match, byPlayer } from './match.js';
import { Practice } from './practice.js';
import { categoryById, DIFFICULTIES, REACTIONS } from '../../shared/game.js';
import { countyById } from '../../shared/counties.js';
import { randomBytes } from 'node:crypto';

export const queue = new Map(); // profile id -> { player, categoryId, difficulty, joinedAt }
// Real people always come first. Anyone waiting is matched at once, whatever quiz or county, and somebody practising
// against the computer is moved over the moment a real opponent arrives. The computer only steps in when nobody is free:
// after ALONE_MS if no other player is on the site, or COMPUTER_MS if somebody is and may still say yes.
const COMPUTER_MS = Number(process.env.COMPUTER_MS || 8000), ALONE_MS = Number(process.env.ALONE_MS || 2500);
const rooms = new Map();        // challenge code -> { guest, creator, challenge }: a friend who opened the link and is waiting
const hosts = new Map();        // challenge code -> creator with the invitation page open

const NAIROBI_DAY = "date_trunc('day', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi'";
const problem = (p, code, message) => send(p, { t: 'error', code, message });

export function leaveQueue(id) {
  clearTimeout(queue.get(id)?.solo);
  if (!queue.delete(id)) return;
  db.query('delete from matchmaking_queue where profile_id = $1', [id]).catch(() => {});
}
const leaveRooms = (id) => {
  for (const [code, r] of rooms) if (r.guest === id) { rooms.delete(code); sendTo(r.creator, { t: 'friend_left', code }); }
  for (const [code, who] of hosts) if (who === id) hosts.delete(code);
};

// Returns false if the player is still in a battle.
function free(p) {
  const m = byPlayer.get(p.profile.id);
  if (m && !m.moveOn(p.profile.id)) { problem(p, 'busy', 'You are already in a match.'); return false; }
  return true;
}

async function eligible(p) {
  const profile = await one(
    `select id, username, county_id, status, status_reason, queue_blocked_until from profiles where id = $1`, [p.profile.id]);
  if (!profile || profile.status !== 'active') { problem(p, 'blocked', 'Your account cannot play right now. Open My Stats to see why or to appeal.'); return false; }
  Object.assign(p.profile, profile);
  return true;
}

async function join(p, msg) {
  const { category, difficulty } = msg;
  if (!categoryById(category) || !DIFFICULTIES.includes(difficulty)) return problem(p, 'bad', 'Choose a category and a level.');
  if (!allow(`queue:${p.profile.id}`, 20, 60)) return problem(p, 'slow', 'You are doing that too quickly. Wait a moment.');
  if (!free(p)) return;
  const [ok, cfg, { n }, cat] = await Promise.all([
    eligible(p), gameConfig(),
    one(`select count(*)::int as n from match_players mp join matches m on m.id = mp.match_id
     where mp.profile_id = $1 and m.mode = 'ranked' and m.status <> 'cancelled' and mp.created_at >= ${NAIROBI_DAY}`, [p.profile.id]),
    one('select is_active from categories where id = $1', [category]),
  ]);
  if (!ok) return;
  if (cfg.matchmaking_open === false) return problem(p, 'closed', 'Matches are paused for maintenance. Please come back soon.');
  if (p.profile.queue_blocked_until > new Date()) {
    const mins = Math.ceil((p.profile.queue_blocked_until - Date.now()) / 60000);
    return problem(p, 'blocked', `You left several matches early. You can play again in ${mins} minute${mins === 1 ? '' : 's'}.`);
  }
  if (n >= cfg.daily_ranked_limit) return problem(p, 'limit', `You have played ${n} ranked matches today. That is the daily limit. You can still challenge friends.`);
  if (!cat?.is_active) return problem(p, 'closed', 'That category is closed for now. Choose another one.');
  if (players.get(p.profile.id) !== p) return; // left while we were checking

  leaveRooms(p.profile.id);
  clearTimeout(queue.get(p.profile.id)?.solo);
  queue.delete(p.profile.id);
  const entry = { player: p, categoryId: category, difficulty, joinedAt: Date.now() };
  queue.set(p.profile.id, entry);
  send(p, { t: 'searching', category, difficulty });
  await seek(entry);
  if (queue.get(p.profile.id) === entry) {
    if (await switchOver(entry) || queue.get(p.profile.id) !== entry) return;
    entry.solo = setTimeout(() => {
      if (queue.get(p.profile.id) !== entry) return;
      leaveQueue(p.profile.id);
      new Practice({ player: p, categoryId: category, difficulty }).prepare();
    }, [...players.keys()].some((id) => id !== p.profile.id && !byPlayer.has(id) && !queue.has(id)) ? COMPUTER_MS : ALONE_MS).unref();
    callIdle(entry);
    db.query(`insert into matchmaking_queue (profile_id, county_id, category_id, difficulty) values ($1,$2,$3,$4)
      on conflict (profile_id) do update set category_id = $3, difficulty = $4, county_id = $2, joined_at = now()`,
    [p.profile.id, p.profile.county_id, category, difficulty])
      .then(() => { if (!queue.has(p.profile.id)) return db.query('delete from matchmaking_queue where profile_id = $1', [p.profile.id]); })
      .catch(() => {});
  }
}

const sameQuiz = (a, b) => a.categoryId === b.categoryId && a.difficulty === b.difficulty;
const rivals = (a, b) => a.player.profile.county_id !== b.player.profile.county_id;
async function metTooOften(a, b) {
  const { n } = await one(
    `select count(*)::int as n from match_players a join match_players b on b.match_id = a.match_id and b.profile_id = $2
     join matches m on m.id = a.match_id
     where a.profile_id = $1 and m.mode = 'ranked' and m.status <> 'cancelled' and a.created_at >= ${NAIROBI_DAY}`, [a, b]);
  return n >= (await gameConfig()).same_pair_daily_limit;
}
// Nothing in a practice match is saved, so it can stop at any point for a real opponent.
async function switchOver(entry) {
  const me = entry.player.profile.id;
  for (const m of new Set(byPlayer.values())) {
    const id = m.mode === 'practice' && m.seats[0].id, p = id && players.get(id);
    if (!p || !m.running() || await metTooOften(me, id)) continue;
    if (queue.get(me) !== entry) return true;
    if (!m.running() || players.get(id) !== p) continue;
    m.stop();
    send(p, { t: 'real_found', from: entry.player.profile.username });
    await join(p, { category: m.categoryId, difficulty: m.difficulty });
    if (queue.get(me) !== entry) return true;
  }
  return false;
}

// Tells people who are only looking around that somebody wants to play. At most once a minute each.
function callIdle({ player, categoryId, difficulty }) {
  for (const [id, other] of players) {
    if (id === player.profile.id || byPlayer.has(id) || queue.has(id) || !allow(`call:${id}`, 1, 60)) continue;
    send(other, { t: 'looking', from: player.profile.username, county: countyById(player.profile.county_id).name, category: categoryId, difficulty });
  }
}

async function seek(entry) {
  const id = entry.player.profile.id;
  // Longest wait first. Map keeps the order in which players joined.
  // Another county comes before the same one, then the same quiz before any other.
  const fit = (e) => 2 * rivals(entry, e) + sameQuiz(entry, e);
  for (const other of [...queue.values()].sort((a, b) => fit(b) - fit(a))) {
    if (other === entry) continue;
    if (await metTooOften(id, other.player.profile.id)) continue;
    // Both must still be waiting after that check.
    if (queue.get(id) !== entry) return;
    if (queue.get(other.player.profile.id) !== other) continue;
    leaveQueue(id);
    leaveQueue(other.player.profile.id);
    // The quiz is the one picked by whoever waited longer.
    const quiz = other;
    const wanted = new Map([entry, other].map((e) => [e.player.profile.id, { category: e.categoryId, difficulty: e.difficulty }]));
    const again = (ids) => ids.forEach((x) => { const p = players.get(x); if (p) join(p, wanted.get(x)).catch(() => {}); });
    new Match({ players: [other.player, entry.player], categoryId: quiz.categoryId, difficulty: quiz.difficulty, mode: 'ranked', onUnready: again }).prepare();
    return;
  }
}

// Friend rooms -------------------------------------------------------------
export async function createChallenge(profileId, { category, difficulty, opponent }) {
  const code = randomBytes(6).toString('base64url').replace(/[-_]/g, 'x');
  let opponentId = null;
  if (opponent) opponentId = (await one("select id from profiles where lower(username) = lower($1) and status = 'active'", [opponent]))?.id ?? null;
  if (opponentId === profileId) opponentId = null;
  await db.query('insert into friend_challenges (code, creator_id, opponent_id, category_id, difficulty) values ($1,$2,$3,$4,$5)', [code, profileId, opponentId, category, difficulty]);
  if (opponentId) {
    const me = await one('select username from profiles where id = $1', [profileId]);
    sendTo(opponentId, { t: 'invited', code, from: me.username, category, difficulty });
  }
  return { code, delivered: !!opponentId && players.has(opponentId) };
}

async function enterRoom(p, { code }) {
  if (typeof code !== 'string' || !allow(`room:${p.profile.id}`, 30, 60)) return;
  if (!free(p) || !(await eligible(p))) return;
  const c = await one("select * from friend_challenges where code = $1 and status = 'open' and expires_at > now()", [code]);
  if (!c) return problem(p, 'gone', 'This challenge has ended. Start a new one.');
  if (c.opponent_id && ![c.creator_id, c.opponent_id].includes(p.profile.id)) return problem(p, 'gone', 'This challenge is for someone else.');
  leaveQueue(p.profile.id);
  const room = { t: 'room', code, category: c.category_id, difficulty: c.difficulty };
  if (c.creator_id === p.profile.id) {
    hosts.set(code, p.profile.id);
    send(p, room);
    return knock(code);
  }
  const before = rooms.get(code);
  if (before && before.guest !== p.profile.id && players.has(before.guest)) return problem(p, 'gone', 'Somebody else is already using this link. Ask for a new one.');
  rooms.set(code, { guest: p.profile.id, creator: c.creator_id, challenge: c });
  send(p, { ...room, hostOnline: players.has(c.creator_id) });
  return knock(code);
}

// A friend is waiting: ask the person who sent the link to accept, on whatever page they are.
function knock(code) {
  const r = rooms.get(code), host = r && players.get(r.creator), guest = r && players.get(r.guest);
  if (!host || !guest) return undefined;
  // They are in the middle of a match, so ask again when it is over.
  const m = byPlayer.get(r.creator);
  if (m && m.state !== 'finished') { clearTimeout(r.later); r.later = setTimeout(() => knock(code), 2000); r.later.unref(); return undefined; }
  // Somebody challenged by name has already said yes, and the sender is on the page waiting for them.
  if (r.challenge.opponent_id && hosts.has(code)) return startFriends(host, code);
  return send(host, { t: 'friend_here', code, from: guest.profile.username, avatar: guest.profile.avatar, county: countyById(guest.profile.county_id).name, category: r.challenge.category_id, difficulty: r.challenge.difficulty });
}
async function startFriends(host, code) {
  const r = rooms.get(code), guest = r && players.get(r.guest);
  if (!r || r.creator !== host.profile.id) return undefined;
  if (!guest) { rooms.delete(code); return send(host, { t: 'friend_left', code }); }
  if (!free(host) || !(await eligible(host)) || rooms.get(code) !== r || !free(guest)) return undefined;
  rooms.delete(code); hosts.delete(code);
  leaveQueue(host.profile.id); leaveQueue(guest.profile.id);
  const m = new Match({ players: [host, guest], categoryId: r.challenge.category_id, difficulty: r.challenge.difficulty, mode: 'friend' });
  await m.prepare();
  if (m.id) await db.query("update friend_challenges set status = 'played', match_id = $2 where id = $1", [r.challenge.id, m.id]);
  return undefined;
}
on('accept_friend', (p, { code }) => startFriends(p, code));
on('decline_friend', (p, { code }) => {
  const r = rooms.get(code);
  if (r?.creator !== p.profile.id) return;
  rooms.delete(code);
  sendTo(r.guest, { t: 'error', code: 'declined', message: `${p.profile.username} cannot play right now. You can play somebody else.` });
});

on('queue', join);
on('leave_queue', (p) => { leaveQueue(p.profile.id); leaveRooms(p.profile.id); send(p, { t: 'left_queue' }); });
on('room', enterRoom);
on('im_ready', (p) => byPlayer.get(p.profile.id)?.ready(p.profile.id));
on('answer', (p, m) => byPlayer.get(p.profile.id)?.answer(p.profile.id, m.index, m.choice));
on('quit', (p) => byPlayer.get(p.profile.id)?.quit(p.profile.id));
on('move_on', (p) => byPlayer.get(p.profile.id)?.moveOn(p.profile.id));
on('rematch', (p) => {
  const m = byPlayer.get(p.profile.id);
  if (!m) return send(p, { t: 'rematch_off' });
  if (m.mode === 'practice') return m.wantRematch(p.profile.id, (old) => new Practice({ player: p, categoryId: old.categoryId, difficulty: old.difficulty }).prepare());
  m.wantRematch(p.profile.id, (pair, old) => new Match({ players: pair, categoryId: old.categoryId, difficulty: old.difficulty, mode: 'rematch' }).prepare());
});
on('react', (p, { i }) => {
  const m = byPlayer.get(p.profile.id);
  if (!m || !REACTIONS[i] || !allow(`react:${p.profile.id}`, 6, 10)) return;
  sendTo(m.other(m.seat(p.profile.id)).id, { t: 'reaction', i });
});
on('refresh_profile', async (p) => {
  const fresh = await one('select id, username, county_id, status, queue_blocked_until from profiles where id = $1', [p.profile.id]);
  if (fresh) Object.assign(p.profile, fresh);
});

// Tells a player whether they are in a match and, if so, brings their screen up to date.
function catchUp(p) {
  const m = byPlayer.get(p.profile.id);
  send(p, { t: 'state', busy: !!m && m.state !== 'finished' });
  m?.returned(p.profile.id);
}
on('where', catchUp);

onPresence(
  (p) => { catchUp(p); for (const [code, r] of rooms) if (r.creator === p.profile.id) knock(code); }, // back from WhatsApp, with a friend already waiting
  (p) => { leaveQueue(p.profile.id); leaveRooms(p.profile.id); byPlayer.get(p.profile.id)?.left(p.profile.id); },
);

// A second look for anyone still waiting, in case two players arrived at the same moment.
setInterval(() => { for (const e of [...queue.values()]) if (queue.get(e.player.profile.id) === e && Date.now() - e.joinedAt > 1500) seek(e).catch(() => {}); }, 3000).unref();
