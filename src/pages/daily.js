import { html, render, $, $$ } from '../lib/dom.js';
import { api, cfg } from '../lib/net.js';
import { state, loadMe } from '../lib/state.js';
import { ensurePlayer } from '../lib/guest.js';
import { avatar, flag } from '../lib/art.js';
import { KEYS, extra } from '../lib/question.js';
import { streakLine, goalList, squares } from '../lib/daily.js';
import { shareWhatsApp, shareX, copy } from '../lib/share.js';
import { play, music } from '../lib/sound.js';
import { categoryById } from '../../shared/game.js';
import '../styles/play.css';

let el, d, q, timers = [], alive = false, sent = false, row = 0;
const later = (f, ms) => timers.push(setTimeout(f, ms));
const clear = () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; };
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const left = (at) => { const m = Math.max(0, Math.ceil((at - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const date = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const shareText = () => `County Battle daily quiz, ${date(d.day)}: ${d.mine.score}/15 for ${state.me?.profile?.county ?? 'my county'}\n${[...d.mine.marks].map((m) => (m === 'g' ? '🟩' : m === 'r' ? '🟥' : '⬛')).join('')}\nCan you beat me?`;

const boardOf = () => html`<section class="patch stack"><div class="board-head"><h2>Today's best</h2><span class="muted num">${d.players} played, average ${d.average}</span></div>${d.top.length ? html`<ol class="mini faces">${d.top.map((r) => html`<li class="${r.you ? 'me' : ''}"><span class="rank num">${r.rank}</span>${avatar(r.avatar, 34)}<span><a href="/u/${r.username}">${r.username}</a><small class="with-flag">${flag(r.county)}${r.county}</small></span><b class="num">${r.score}<small> in ${seconds(r.ms)}</small></b></li>`)}</ol>` : html`<p class="empty">Nobody has finished today's quiz yet. Be the first.</p>`}</section>`;
function overview() {
  music('anthem');
  document.body.classList.remove('in-play');
  const done = d.state === 'done';
  render(el, html`<div class="narrow page stack-l"><div class="stack" style="text-align:center"><p class="eyebrow">${date(d.day)}</p><h1>${done ? `You scored ${d.mine.score} of 15` : 'Daily quiz'}</h1>
      ${done ? html`<p>${squares(d.mine.marks)}</p><p class="lead">${d.mine.rank ? `Number ${d.mine.rank} of ${d.players} today` : 'Finished'}, in ${seconds(d.mine.ms)}.</p>` : html`<p class="lead">Five questions, the same for everyone in Kenya today. You get one try, and the clock keeps running if you leave.</p>`}</div>
    <div class="patch">${streakLine(d.streak)}<p class="muted small-text">Any quiz or match counts. Miss one day in a week and your streak is safe.</p></div>
    ${done ? html`<div class="stack"><button class="btn primary big" data-act="wa">Share on WhatsApp</button><div class="actions"><button class="btn" data-act="x">Share on X</button><button class="btn" data-act="copy">Copy result</button></div><a class="btn wide" href="/">Play a match for your county</a><p class="muted" style="text-align:center">Next quiz in ${left(d.endsAt)}</p></div>` : html`<button class="btn primary big" data-act="start">${d.state === 'started' ? 'Continue' : "Start today's quiz"}</button>`}
    <section class="patch stack"><h2>Today's goals</h2>${goalList(d.goals)}</section>${boardOf()}</div>`);
}
async function load() { d = await api('daily'); if (alive) overview(); }

async function next() {
  clear();
  const r = await api('daily/next', { method: 'POST', body: {} });
  if (!alive) return undefined;
  if (r.done) { await load(); return play('win'); }
  q = r; sent = false;
  document.body.classList.add('in-play');
  music('battle');
  const pips = [...q.marks].map((m) => (m === 'g' ? 'right' : 'wrong'));
  render(el, html`<div class="battle stage"><div class="solo"><span>${categoryById(q.category).name}</span><span class="secs" id="secs" role="timer"></span><span>Question ${q.index + 1} of ${q.total}, ${q.score} points</span><div class="pips" id="pips">${[0, 1, 2, 3, 4].map((i) => html`<i class="${pips[i] ?? (i === q.index ? 'on' : '')}"></i>`)}</div></div>
    <div class="timer"><i id="time-line"></i></div><h1 class="q ${q.text.length > 75 ? 'long' : ''}">${q.text}</h1>${extra(q)}
    <div class="answers ${q.options.some((o) => o.length > 15) ? 'wordy' : ''}" id="answers">${q.options.map((o, i) => html`<button type="button" class="answer" data-act="answer" data-i="${i}"><span class="key">${KEYS[i]}</span><span>${o}</span></button>`)}</div><div class="after" id="after" aria-live="polite"></div></div>`);
  scrollTo(0, 0);
  const end = Date.now() + q.left;
  $('#time-line').animate([{ transform: `scaleX(${q.left / q.limit})` }, { transform: 'scaleX(0)' }], { duration: q.left, fill: 'forwards' });
  const tick = () => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)), e = $('#secs'); if (!e || e.textContent === String(s)) return; e.textContent = s; e.classList.toggle('low', s <= 4); if (s <= 4 && s > 0) { play('tick', 0.9, 4 - s); e.classList.remove('beat'); void e.offsetWidth; e.classList.add('beat'); } };
  tick();
  timers.push(setInterval(tick, 200));
  later(() => submit(null), q.left);
  return undefined;
}
async function submit(choice) {
  if (sent) return;
  sent = true;
  clear();
  $('#time-line')?.getAnimations().forEach((a) => a.pause());
  $$('.answer').forEach((b, i) => { b.disabled = true; b.classList.toggle('mine', i === choice); });
  let r;
  for (let n = 0; !r; n++) {
    try { r = await api('daily/answer', { method: 'POST', body: { index: q.index, choice } }); } catch (e) {
      if (e.status === 409 || n > 3) return next().catch(failed);
      await new Promise((ok) => { setTimeout(ok, 600 * (n + 1)); });
    }
  }
  if (!alive) return;
  const good = r.mark === 'g';
  row = good ? row + 1 : 0;
  play(good ? 'correct' : 'wrong', 1, good ? [0, 0, 2, 4, 7][row - 1] ?? 7 : 0);
  $('#answers').classList.add('shown');
  $$('.answer').forEach((b, i) => { b.classList.remove('mine'); b.classList.toggle('right', i === r.correct); b.classList.toggle('wrong', i === choice && i !== r.correct); });
  $$('#pips i')[q.index].className = good ? 'right' : 'wrong';
  render($('#after'), html`<b class="${good ? 'plus' : ''}">${good ? 'Correct. +3 points' : r.mark === '-' ? 'Time is up. 0 points' : 'Not this time. 0 points'}</b><p class="muted">${r.explanation}</p>`);
  later(() => next().catch(failed), 2600);
}
const failed = (e) => { if (alive) render(el, html`<div class="narrow page stack"><h1>The quiz stopped</h1><p class="muted">${e.message}</p><button class="btn primary" data-act="start">Continue</button></div>`); };

export default {
  title: 'Daily quiz',
  async render(box) { el = box; alive = true; row = 0; await Promise.all([loadMe().catch(() => {}), load()]); },
  leave() { alive = false; clear(); },
  actions: {
    async start() { if (await ensurePlayer()) await next().catch(failed); },
    answer(b) { submit(Number(b.dataset.i)); },
    wa: () => shareWhatsApp(shareText(), `${cfg.url}/daily`),
    x: () => shareX(shareText(), `${cfg.url}/daily`),
    copy: () => copy(`${shareText()}\n${cfg.url}/daily`, 'Result copied.'),
  },
};
