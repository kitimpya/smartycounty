import { html, render, $, $$, n, toast, dialog, confirmBox, reportBox } from '../lib/dom.js';
import { api } from '../lib/net.js';
import { live, listen, send, serverNow } from '../lib/live.js';
import { state, prefs, loadMe } from '../lib/state.js';
import { resultUrl, shareX, shareWhatsApp, cardDialog, makeCard } from '../lib/share.js';
import { music, play } from '../lib/sound.js';
import { celebrate } from '../lib/award.js';
import { ensurePlayer } from '../lib/guest.js';
import { art, avatar, figure, flag, itemName } from '../lib/art.js';
import { profileCard } from '../lib/banner.js';
import { randomCharacter } from '../../shared/wardrobe.js';
import { KEYS, extra } from '../lib/question.js';
import { nightOn, nightEnds } from '../lib/night.js';
import { offer, remindActions } from '../lib/remind.js';
import { goalList } from '../lib/daily.js';
import { ICONS } from '../lib/icons.js';
import { progress } from '../../shared/showcase.js';
import { CATEGORIES, categoryById, DIFFICULTIES, REACTIONS, REPORT_PLAYER_REASONS, REPORT_QUESTION_REASONS } from '../../shared/game.js';
import '../styles/play.css';

let el, off, timers = [], match = null, result = null, want = null, phase = '', question = null, marks = [];
const later = (fn, ms) => timers.push(setTimeout(fn, Math.max(0, ms)));
const every = (fn, ms) => timers.push(setInterval(fn, ms));
const clear = () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; };
const me = () => match.players[match.you], them = () => match.players[1 - match.you];
const go = async (...a) => (await import('../main.js')).go(...a);
const enter = (name) => { clear(); phase = name; music(name === 'result' || name === 'stopped' ? 'sunset' : name === 'searching' || name === 'waiting' ? 'lake' : 'battle'); };

/* ---- Finding a stranger ---- */
function searching() {
  enter('searching');
  const since = Date.now();
  render(el, html`<div class="narrow stage center"><div class="versus finding-pair"><div class="patch">${figure(state.me?.profile?.avatar, 150)}<strong>${state.me?.profile?.username ?? 'You'}</strong><span class="muted with-flag">${flag(state.me?.profile?.county)}${state.me?.profile?.county ?? ''}</span></div><em>vs</em><div class="patch"><span id="who-next"><img class="art figure mystery" src="/avatar/${randomCharacter()}.webp" alt="" width="150" height="225"></span><strong>Who will it be?</strong><span class="muted num" id="wait">0:00</span></div></div>
    <h1>Finding a Stranger</h1><p class="muted">${categoryById(want.category).name}, ${want.difficulty === 'advanced' ? 'Advanced' : 'Standard'}. We look for a real player first. If nobody is free, you practise against the computer.</p>
    <p class="muted" id="hint"></p>
    <div class="stack"><button class="btn wide" data-act="friend">Play with a friend instead</button><button class="btn wide" data-act="switch">Change category</button><button class="btn wide" data-act="cancel">Cancel</button></div></div>`);
  every(() => { const s = Math.floor((Date.now() - since) / 1000); $('#wait').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000);
  // Shadows of a few characters take turns. Each one shows only once its picture has arrived.
  const shadows = Array.from({ length: 4 }, () => randomCharacter());
  let at = 0;
  every(async () => { const next = new Image(); next.src = `/avatar/${shadows[at++ % 4]}.webp`; try { await next.decode(); } catch { return; } const now = $('#who-next img'); if (now) now.src = next.src; }, 900);
  later(() => { if ($('#hint')) $('#hint').textContent = 'Still looking. If nobody is free, you will play the computer in a moment.'; }, 5000);
}

/* ---- Matched and countdown ---- */
const badge = () => (match.mode === 'ranked' ? html`<span class="tag good">Ranked${match.double ? ', double points' : ''}</span>` : match.mode === 'practice' ? '' : html`<span class="tag">Friendly, unranked</span>`);
function versus(extra) {
  render(el, html`<div class="narrow stage center" style="width:min(760px,100% - 28px)"><p class="muted">${categoryById(match.category).name} ${badge()}</p>
    <div class="versus"><div class="patch">${figure(me().avatar, 150)}<strong>${me().username}</strong><span class="muted with-flag">${flag(me().county)}${me().county}</span></div><em>vs</em><div class="patch">${figure(them().avatar, 150)}<strong>${them().username}</strong><span class="muted with-flag">${flag(them().county)}${them().county}</span></div></div>${extra}</div>`);
}
function countdown(startAt) {
  enter('countdown');
  versus(html`<div class="count" id="count" role="timer" aria-live="assertive"></div><p class="muted">Get ready</p>`);
  const show = (s) => { const c = $('#count'); if (!c) return; c.textContent = s; play(s === 'GO!' ? 'go' : 'tick'); c.classList.remove('tick'); void c.offsetWidth; c.classList.add('tick'); };
  const left = startAt - serverNow();
  for (const s of [4, 3, 2, 1, 0]) if (left - s * 1000 > -900) later(() => show(s), left - s * 1000);
  later(() => show('GO!'), left + 350);
}

/* ---- Battle ---- */
const side = (p, i) => html`<div class="side">${avatar(p.avatar, 48)}<span class="name">${p.username}</span><span class="county with-flag">${flag(p.county)}${p.county}</span><div class="score" id="score-${i}">${p.score}</div><div class="state" id="state-${i}"></div></div>`;
const pips = () => html`${[0, 1, 2, 3, 4].map((i) => html`<i class="${marks[i] ?? (i === question.index ? 'on' : '')}"></i>`)}`;

function ask(q) {
  enter('question');
  question = q;
  question.mine = null;
  document.activeElement?.blur?.();
  render(el, html`<div class="battle stage"><div class="sides">${side(me(), 0)}
      <div class="mid"><span>${categoryById(match.category).name}</span><span class="secs" id="secs" role="timer"></span><span>Question ${q.index + 1} of ${q.total}</span><div class="pips" id="pips">${pips()}</div></div>${side(them(), 1)}</div>
    <div class="timer"><i id="time-line"></i></div>
    <h1 class="q ${q.text.length > 75 ? 'long' : ''}">${q.text}</h1>${extra(q)}
    <div class="answers ${q.options.some((o) => o.length > 15) ? 'wordy' : ''}" id="answers">${q.options.map((o, i) => html`<button type="button" class="answer" data-act="answer" data-i="${i}"><span class="key">${KEYS[i]}</span><span>${o}</span></button>`)}</div>
    <div class="after" id="after" aria-live="polite"></div>
    <div class="react" aria-label="Quick messages">${REACTIONS.slice(0, 7).map((r, i) => html`<button type="button" data-act="react" data-i="${i}">${r}</button>`)}</div>
    <button type="button" class="quit" data-act="quit">Leave match</button></div>`);
  if (!q.resumed) scrollTo(0, 0);
  const total = q.closesAt - q.opensAt, left = Math.max(0, q.closesAt - serverNow());
  const bar = $('#time-line');
  bar.animate([{ transform: `scaleX(${Math.min(1, left / total)})` }, { transform: 'scaleX(0)' }], { duration: left, fill: 'forwards' });
  const tick = () => { const s = Math.max(0, Math.ceil((q.closesAt - serverNow()) / 1000)); const e = $('#secs'); if (e) { if (e.textContent === String(s)) return; e.textContent = s; e.classList.toggle('low', s <= 4); if (s <= 4 && s > 0) { play('tick', 0.9, 4 - s); e.classList.remove('beat'); void e.offsetWidth; e.classList.add('beat'); } } };
  tick();
  every(tick, 200);
  away();
}
function away() { if (phase === 'question' && them().away) status(1, 'Reconnecting'); }
const status = (i, text) => { const s = $(`#state-${i}`); if (s) s.textContent = text; };

function locked(choice) {
  play('tap');
  question.mine = choice;
  $$('.answer').forEach((b, i) => { b.disabled = true; b.classList.toggle('mine', i === choice); });
  $('#answers')?.classList.add('locked');
  status(0, 'Locked in');
}
function reveal(m) {
  if (!question || m.index !== question.index) return;
  clear();
  phase = 'reveal';
  $('#time-line')?.getAnimations().forEach((a) => a.pause());
  const my = m.picks[match.you], their = m.picks[1 - match.you];
  match.players.forEach((p, i) => { p.score = m.scores[i]; });
  marks[m.index] = my.correct ? 'right' : 'wrong';
  const run = marks.slice(0, m.index + 1).reverse().findIndex((x) => x !== 'right'), row = run < 0 ? m.index + 1 : run;
  play(my.correct ? 'correct' : 'wrong', 1, my.correct ? [0, 0, 2, 4, 7, 9][row] ?? 9 : 0);
  $('#answers')?.classList.add('shown');
  $$('.answer').forEach((b, i) => {
    b.disabled = true;
    b.classList.remove('mine');
    b.classList.toggle('right', i === m.correct);
    b.classList.toggle('wrong', i !== m.correct && (my.choice === i || their.choice === i));
    const who = [my.choice === i && 'You', their.choice === i && them().username.slice(0, 14)].filter(Boolean);
    if (who.length) b.insertAdjacentHTML('beforeend', String(html`<span class="who">${who.join(', ')}</span>`));
  });
  $('#score-0').textContent = me().score;
  $('#score-1').textContent = them().score;
  render($('#pips'), pips());
  render($('#after'), html`<b class="${my.correct ? 'plus' : ''}">${my.correct ? `Correct. +${my.points} points` : my.choice === null ? 'Time is up. 0 points' : 'Not this time. 0 points'}</b><p class="muted">${m.explanation}</p>`);
}

/* ---- Result ---- */
const shareText = () => {
  const r = result.players[result.you], o = result.players[1 - result.you];
  if (result.mode === 'ranked' && r.outcome === 'win' && r.streak >= 3) return `I just won ${r.streak} consecutive matches on County Battle representing ${r.county}! Who can beat me? Challenge your county today. #CountyBattle`;
  if (r.outcome === 'win') return `I just beat ${o.county} ${r.score}–${o.score} on County Battle representing ${r.county}! Who can beat me? #CountyBattle`;
  return `I just played for ${r.county} on County Battle and scored ${r.score} points. Can your county do better? #CountyBattle`;
};
// One true reason to play again, and how near the next trophy is.
const nudge = (r, ranked) => (nightOn() ? `Double points until ${nightEnds()}` : !ranked ? 'A real player may be free now' : r.outcome === 'win' ? (r.streak > 1 ? `Keep your ${r.streak}-win streak going` : 'Win again to start a streak') : r.outcome === 'draw' ? 'Settle it with a win' : 'Win the next one back');
function goalBox(r) {
  if (!r.points) return '';
  const near = [[result.category, categoryById(result.category).name, r.points.category], ['overall', 'All-round', r.points.overall]]
    .map(([scope, name, have]) => ({ scope, name, have, ...progress(scope, have ?? 0) })).filter((g) => g.next).sort((a, b) => (a.target - a.have) - (b.target - b.have))[0];
  if (!near) return '';
  const gap = near.target - near.have;
  return html`<div class="patch near">${art(`trophy/${near.scope}-${near.next}`, '', 58, 'locked')}<div><b>${n(gap)} more point${gap === 1 ? '' : 's'} to win this trophy</b><small class="muted">${near.name} ${near.next}</small><div class="meter"><i style="width:${Math.max(4, Math.round((near.have / near.target) * 100))}%"></i></div></div></div>`;
}
// Four other quizzes, one tap each.
const others = () => CATEGORIES.filter((c) => c.id !== result.category).map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, c]) => c);
// Today's goals after a match. They count up as you play.
const today = (id) => api('daily').then((d) => {
  if (phase !== 'result' || result?.matchId !== id || !$('#today')) return;
  const left = d.goals.filter((g) => g.have < g.need).length;
  render($('#today'), html`<section class="patch stack"><h2>${left ? `${left} of today's goals left` : "All of today's goals done"}</h2>${goalList(d.goals)}${d.state === 'done' ? '' : html`<a class="btn wide" href="/daily">Play today's quiz</a>`}</section>`);
}).catch(() => {});
function finished() {
  enter('result');
  history.replaceState(null, '', '/play');
  const r = result.players[result.you], o = result.players[1 - result.you], ranked = result.mode === 'ranked', practice = result.mode === 'practice';
  const line = (k, v, c = '') => html`<div class="${c}"><dt>${k}</dt><dd>${v}</dd></div>`;
  const why = o.abandoned ? `${o.username} left the match.` : r.abandoned ? 'You left the match.' : '';
  render(el, html`<div class="narrow page stack-l" style="width:min(760px,100% - 28px)">
    <div><h1 class="verdict ${r.outcome}">${{ win: 'Victory', loss: 'Defeat', draw: 'Draw' }[r.outcome]}</h1><p class="muted" style="text-align:center">${why} ${categoryById(result.category).name}, ${result.difficulty === 'advanced' ? 'Advanced' : 'Standard'} ${ranked ? html`<span class="tag good">Ranked</span>` : practice ? '' : html`<span class="tag">Friendly, unranked</span>`}</p></div>
    <div class="hem"><div class="inner final"><div>${figure(r.avatar, 120)}<div class="n num">${r.score}</div><strong>${r.username}</strong><span class="muted with-flag">${flag(r.county)}${r.county}</span></div><span class="muted">to</span><div>${figure(o.avatar, 120)}<div class="n num">${o.score}</div><strong>${o.username}</strong><span class="muted with-flag">${practice ? '' : flag(o.county)}${o.county}</span></div></div></div>
    <div class="stack next-up"><button class="btn primary big again" data-act="again">Play Another Game<small>${nudge(r, ranked)}</small></button>${goalBox(r)}<button class="btn wide" data-act="card">Download Match Card</button></div>
    ${r.achievements.length || r.trophies.length ? html`<div class="shelf" style="justify-content:center">${r.trophies.map((t) => html`<figure>${art(t, '', 128)}<figcaption>${itemName(t)}<small>New trophy</small></figcaption></figure>`)}${r.achievements.map((a) => html`<figure>${art(`medal/${a.id}`, '', 128)}<figcaption>${a.name}<small>New medal</small></figcaption></figure>`)}</div>` : ''}
    ${state.me?.anonymous ? profileCard(true) : ''}
    <div class="duo"><dl class="patch sum">${line('Correct answers', r.correct)}${line('Incorrect answers', r.incorrect)}${r.unanswered ? line('Not answered', r.unanswered) : ''}${line('Answer points', r.score)}${line(r.outcome === 'draw' ? 'Draw bonus' : 'Winning bonus', `+${r.bonus}`)}${result.double ? line('Quiz night double', `+${r.score + r.bonus}`) : ''}${line('Total points', r.total, 'total')}</dl>
      <dl class="patch sum">${ranked ? html`${line(`Points for ${r.county}`, `+${r.total}`, 'total')}${line('Winning streak', r.streak)}${line('Best streak', r.bestStreak)}${line('Your rank in Kenya', `#${n(r.nationalRank)}`)}${line(`${r.county} rank`, `#${n(r.countyRank)} of 47`)}${r.chase ? html`<p class="chase">${r.county} is only <b class="num">${n(r.chase.gap)}</b> point${r.chase.gap === 1 ? '' : 's'} behind ${r.chase.name}.</p>` : ''}` : practice ? html`<p class="muted">This match was unranked, so nothing was saved and no points were counted. Play a real person to score for ${r.county}.</p>` : html`<p class="muted">Friendly matches do not change points, streaks or leaderboards. Play a stranger to score for ${r.county}.</p>`}</dl></div>
    <section class="patch stack"><h2>Try a different quiz</h2><div class="kinds pick">${others().map((c) => html`<button type="button" class="kind" data-act="jump" data-id="${c.id}">${ICONS[c.id]}${c.name}</button>`)}</div></section>
    <div id="today"></div>
    ${offer()}
    <div class="stack"><button class="btn primary big" data-act="again">Play Another Stranger</button><button class="btn wide" data-act="friend">Play with a Friend</button>
      <div class="actions">${practice ? '' : html`<button class="btn" data-act="rematch" id="rematch" ${result.canRematch ? '' : html`disabled`}>Request Rematch</button>`}<button class="btn" data-act="switch">Change Category</button>
      ${practice ? '' : html`<button class="btn" data-act="wa">Share on WhatsApp</button><button class="btn" data-act="x">Share on X</button>
      <button class="btn" data-act="streakCard">Download Winning Streak</button>
      <button class="btn" data-act="review">Review Answers</button><button class="btn" data-act="follow" data-name="${o.username}">Follow ${o.username}</button><button class="btn" data-act="addFriend" data-name="${o.username}">Add friend</button><button class="btn" data-act="reportPlayer">Report Player</button>`}</div></div>
    <div id="review"></div></div>`);
  today(result.matchId);
  scrollTo(0, 0);
  play({ win: 'win', loss: 'lose', draw: 'draw' }[r.outcome]);
  // Trophies and medals from this match, once the result has sunk in.
  // After a long sitting, a kind word.
  try { const c = Number(sessionStorage.played || 0) + 1; sessionStorage.played = c; if (c % 20 === 0) toast(`That is ${c} matches in one go. Rest your eyes for a bit. Your streak is safe.`); } catch { /* storage is off */ }
  const won = [...r.trophies, ...r.achievements.map((a) => `medal/${a.id}`)], seen = result.matchId;
  if (won.length) later(() => { if (phase === 'result' && result?.matchId === seen) celebrate(won, Object.fromEntries(r.achievements.map((a) => [`medal/${a.id}`, a.name]))); }, 1900);
}
const rematchButton = (text, disabled) => { const b = $('#rematch'); if (b) { b.textContent = text; b.disabled = disabled; } };

async function chooseCategory() {
  const r = await dialog(html`<form class="stack"><h2>Change category</h2><div class="field"><label for="c">Category</label><select class="input" id="c" name="category">${CATEGORIES.map((c) => html`<option value="${c.id}" ${c.id === (want?.category ?? prefs.category) ? html`selected` : ''}>${c.name}</option>`)}</select></div>
    <div class="field"><label for="d">Difficulty</label><select class="input" id="d" name="difficulty"><option value="standard">Standard</option><option value="advanced" ${(want?.difficulty ?? prefs.difficulty) === 'advanced' ? html`selected` : ''}>Advanced</option></select></div>
    <div class="row"><button class="btn primary">Find a stranger</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
  if (!r) return;
  if (!['searching', 'result', 'stopped'].includes(phase)) return; // a match arrived while choosing
  prefs.category = r.category;
  prefs.difficulty = r.difficulty;
  search(r);
}
function search(w) {
  want = { category: w.category, difficulty: w.difficulty };
  match = result = null;
  history.replaceState(null, '', `/play?category=${want.category}&level=${want.difficulty}`);
  searching();
  if (live.ready) send({ t: 'queue', ...want });
}
function stopped(title, text) {
  enter('stopped');
  render(el, html`<div class="narrow stage center"><h1>${title}</h1><p class="muted">${text}</p><div class="stack">${want ? html`<button class="btn primary wide" data-act="again">Find another stranger</button>` : ''}<a class="btn wide" href="/">Go to the home page</a></div></div>`);
}

function onMessage(m) {
  switch (m.t) {
    case 'state':
      if (m.busy) return;
      if (want && ['searching', 'question', 'countdown', 'reveal', 'matched'].includes(phase)) {
        if (phase === 'searching') send({ t: 'queue', ...want }); else stopped('That match has ended', 'The connection was lost for too long.');
      } else if (!want && !result) later(() => { if (!match && !result) go('/', { replace: true }); }, 700);
      return;
    case 'matched':
      // Coming back to a match in progress keeps the scores and progress already on screen.
      if (match?.matchId !== m.matchId) { marks = []; result = null; }
      match = m;
      if (m.mode !== 'ranked' && m.mode !== 'practice') want = null;
      if (!['question', 'reveal', 'countdown'].includes(phase)) { enter('matched'); play('match'); versus(html`<p class="lead">${m.mode === 'ranked' ? 'Opponent found' : m.mode === 'practice' ? 'Get ready to play' : 'You are both here'}</p>`); }
      send({ t: 'im_ready' });
      return;
    case 'countdown': return countdown(m.startAt);
    case 'question': return ask(m);
    case 'locked': return m.index === question?.index ? locked(m.choice) : undefined;
    case 'opponent_answered': return status(1, 'Answered');
    case 'reveal': return reveal(m);
    case 'opponent_away': if (match) { them().away = true; status(1, 'Reconnecting'); toast(`${them().username} lost connection. They have 15 seconds to come back.`); } return;
    case 'opponent_back': if (match) { them().away = false; status(1, 'Back'); } return;
    case 'reaction': {
      const s = $('#state-1');
      if (s) { render(s, html`<span class="bubble">${REACTIONS[m.i]}</span>`); setTimeout(() => { if (s.isConnected) s.textContent = ''; }, 2500); }
      return;
    }
    case 'result':
      result = m;
      if (!want && m.mode === 'ranked') want = { category: m.category, difficulty: m.difficulty };
      loadMe(true).catch(() => {});
      return finished();
    case 'real_found': match = null; question = null; want ??= { category: prefs.category, difficulty: prefs.difficulty }; toast(`${m.from} is here to play. Moving you to a real match.`); return searching();
    case 'cancelled':
      if (/not ready/.test(m.reason) && want) { match = null; toast(`${m.reason} Looking for someone else.`); return searching(); }
      return stopped('The match was called off', `${m.reason} No points were counted.`);
    case 'rematch_asked': rematchButton('Accept Rematch', false); return toast(`${m.username} wants a rematch.`, { label: 'Accept', run: () => send({ t: 'rematch' }) });
    case 'rematch_waiting': return rematchButton('Waiting for a reply', true);
    case 'rematch_off': return rematchButton('Rematch not available', true);
    case 'closed': if (['question', 'countdown', 'reveal', 'searching'].includes(phase)) { status(0, 'Reconnecting'); toast('Connection lost. Reconnecting.'); } return;
    case 'error':
      if (m.code === 'auth') return go('/', { replace: true });
      if (m.code === 'busy') return;
      return stopped('You cannot play right now', m.message);
    default:
  }
}

export default {
  title: 'Play',
  async render(root, _, q) {
    el = root;
    match = result = question = want = null;
    marks = [];
    if (categoryById(q.get('category'))) want = { category: q.get('category'), difficulty: DIFFICULTIES.includes(q.get('level')) ? q.get('level') : 'standard' };
    if (want) searching(); else { enter('waiting'); render(el, html`<div class="narrow stage center"><p class="muted" role="status">Getting your match</p></div>`); }
    off?.();
    off = listen(onMessage);
    await loadMe();
    if (!state.me?.profile && !(await ensurePlayer())) return go('/', { replace: true });
    if (!live.ready || phase !== 'searching' && phase !== 'waiting') return undefined;
    // Already connected: join the queue, or ask the server to send the match again.
    if (want) send({ t: 'queue', ...want }); else send({ t: 'where' });
    return undefined;
  },
  leave() {
    if (phase === 'searching') send({ t: 'leave_queue' });
    if (['countdown', 'question', 'reveal', 'matched'].includes(phase)) send({ t: 'quit' });
    if (phase === 'result') send({ t: 'move_on' });
    off?.();
    off = null;
    clear();
    phase = '';
  },
  actions: {
    ...remindActions,
    cancel: () => go('/'),
    switch: chooseCategory,
    again: () => search(want ?? prefs),
    jump(b) { prefs.category = b.dataset.id; search({ category: b.dataset.id, difficulty: result?.difficulty ?? prefs.difficulty }); },
    answer(b) { const i = Number(b.dataset.i); if (phase !== 'question' || question.mine !== null) return; if (send({ t: 'answer', index: question.index, choice: i })) locked(i); else toast('You are offline. Reconnecting.'); },
    react(b) { send({ t: 'react', i: Number(b.dataset.i) }); status(0, b.textContent); },
    async quit() { if (await confirmBox('Leave this match?', 'Your opponent wins. You keep the points for the questions you have finished, but your streak ends.', 'Leave match', true)) send({ t: 'quit' }); },
    rematch: () => (result?.mode === 'practice' ? search(want ?? prefs) : send({ t: 'rematch' })), // a real player may be free by now
    x: () => shareX(shareText(), resultUrl(result.slug)),
    wa: () => shareWhatsApp(shareText(), resultUrl(result.slug)),
    // Matches against the computer are not saved, so that card is made from the result on the screen.
    card: () => cardDialog(result.slug ? () => api(`result/${result.slug}`) : () => {
      const me = result.players[result.you], o = result.players[1 - result.you];
      return { kind: 'match', data: { ...me, mode: result.mode, category: result.category, difficulty: result.difficulty, rival: { username: o.username, avatar: o.avatar, county: o.county, score: o.score } } };
    }),
    streakCard: () => cardDialog(makeCard('streak')),
    async review() {
      const rows = await api(`match/${result.matchId}/review`);
      render($('#review'), html`<div class="patch"><h2>Your answers</h2><ol class="review">${rows.map((q) => html`<li class="stack" style="gap:6px"><h3>${q.position + 1}. ${q.text}</h3>${extra(q)}<p>Correct answer: <b class="up">${q.options[q.correct]}</b></p>${q.choice === q.correct ? '' : html`<p>You chose: <b class="down">${q.choice === null ? 'nothing' : q.options[q.choice]}</b></p>`}<p class="muted">${q.explanation}</p><div><button class="text-link small-text" data-act="reportQuestion" data-id="${q.id}">Report Question</button></div></li>`)}</ol></div>`);
      $('#review').scrollIntoView({ behavior: 'smooth' });
    },
    async reportQuestion(b) {
      const r = await reportBox('Report this question', REPORT_QUESTION_REASONS);
      if (!r) return;
      await api('report/question', { method: 'POST', body: { questionId: b.dataset.id, reason: r.reason, details: r.details } });
      b.disabled = true;
      toast('Thank you. We will check that question.');
    },
async follow(b) { const them = await api(`player/${encodeURIComponent(b.dataset.name)}`, { auth: false }); if (!them.social.length) return toast(`${them.username} has not added any social media yet.`); return (await import('../lib/follow.js')).followDialog(them); },
    async addFriend(b) { await api(`friends/${encodeURIComponent(b.dataset.name)}`, { method: 'PUT' }); b.disabled = true; b.textContent = 'Friend added'; toast(`${b.dataset.name} is in your friends. See their stats in your dashboard.`); },
    async reportPlayer() {
      const o = result.players[1 - result.you];
      const r = await reportBox(`Report ${o.username}`, REPORT_PLAYER_REASONS);
      if (!r) return;
      await api('report/player', { method: 'POST', body: { username: o.username, matchId: result.matchId, reason: r.reason, details: r.details } });
      toast('Thank you. A moderator will look at this.');
    },
  },
};
