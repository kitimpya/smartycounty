// Small pieces of the daily quiz that show in more than one place.
import { html } from './dom.js';
import { DI } from './dash.js';

const days = (k) => `day${k === 1 ? '' : 's'}`;
export const streakLine = (s) => html`<p class="run ${s.today ? 'lit' : ''}">${DI.flame}<b class="num">${s.days}</b><span>${s.days ? (s.today ? `${days(s.days)} in a row. See you tomorrow.` : `${days(s.days)} in a row. Play today to keep it going.`) : 'Play today to start a daily streak.'}</span></p>`;
export const goalList = (goals) => html`<ul class="today-goals">${goals.map((g) => html`<li class="${g.have >= g.need ? 'done' : ''}"><span>${g.name}</span><b class="num">${g.have >= g.need ? 'Done' : `${g.have} of ${g.need}`}</b><div class="meter"><i style="width:${(g.have / g.need) * 100}%"></i></div></li>`)}</ul>`;
export const squares = (marks) => html`<span class="squares" role="img" aria-label="${[...marks].map((m) => (m === 'g' ? 'right' : m === 'r' ? 'wrong' : 'no answer')).join(', ')}">${[...marks].map((m) => html`<i class="${m === 'g' ? 'g' : m === 'r' ? 'r' : ''}"></i>`)}</span>`;
export const dailyCard = (d) => html`<div class="patch daily-card"><div class="stack" style="gap:8px"><p class="eyebrow">New every day at midnight</p><h2>${d.state === 'done' ? `Today: ${d.mine.score} of 15` : "Today's quiz"}</h2>
  <p class="muted">${d.state === 'done' ? html`${squares(d.mine.marks)} ${d.mine.rank ? `Number ${d.mine.rank} of ${d.players} today.` : ''}` : 'Five questions, the same for all of Kenya. One try, about a minute.'}</p>${streakLine(d.streak)}</div>
  <a class="btn ${d.state === 'done' ? '' : 'primary'}" href="/daily">${d.state === 'done' ? "See today's results" : d.state === 'started' ? "Finish today's quiz" : "Play today's quiz"}</a></div>`;
