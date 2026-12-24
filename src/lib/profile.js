// Pieces shared by the public profile and My Stats.
import { html, n, ago } from './dom.js';
import { CATEGORIES, categoryById } from '../../shared/game.js';
import { art, itemName } from './art.js';
import { pager } from '../pages/boards.js';

export const tiles = (s, best) => html`<dl class="tiles"><div><dt>Points</dt><dd>${n(s.points)}</dd></div><div><dt>Rank in Kenya</dt><dd>${s.nationalRank ? `#${n(s.nationalRank)}` : '–'}</dd></div><div><dt>Rank in county</dt><dd>${s.countyRank ? `#${n(s.countyRank)}` : '–'}</dd></div><div><dt>Current streak</dt><dd>${best.current}</dd></div><div><dt>Best streak</dt><dd>${best.best}</dd></div><div><dt>Won</dt><dd>${n(s.wins)}</dd></div><div><dt>Lost</dt><dd>${n(s.losses)}</dd></div><div><dt>Drawn</dt><dd>${n(s.draws)}</dd></div><div><dt>Win rate</dt><dd>${s.winRate}%</dd></div><div><dt>Accuracy</dt><dd>${s.accuracy}%</dd></div></dl>`;
export const overall = (p) => p.streaks.find((s) => s.scope === 'overall') ?? { current: 0, best: 0 };
export const categoryTable = (p, extra) => html`<div class="table-box scroll"><table><thead><tr><th class="l">Category</th><th>Points</th><th>Won</th><th>Lost</th><th>Drawn</th><th>Accuracy</th><th>Streak</th><th>Best</th>${extra ? html`<th></th>` : ''}</tr></thead><tbody>${CATEGORIES.map((c) => { const s = p.categories.find((x) => x.id === c.id) ?? { points: 0, wins: 0, losses: 0, draws: 0, accuracy: 0 }, k = p.streaks.find((x) => x.scope === c.id) ?? { current: 0, best: 0 }; return html`<tr><td class="l"><a href="/category/${c.slug}">${c.name}</a></td><td class="strong">${n(s.points)}</td><td>${s.wins}</td><td>${s.losses}</td><td>${s.draws}</td><td>${s.accuracy}%</td><td>${k.current}</td><td>${k.best}</td>${extra ? extra(c) : ''}</tr>`; })}</tbody></table></div>`;
export const badges = (list) => (list.length ? html`<div class="shelf">${list.map((a) => html`<figure title="${a.description}">${art(`medal/${a.id}`, '', 92)}<figcaption>${a.name}<small>${a.threshold} wins in a row</small></figcaption></figure>`)}</div>` : html`<p class="muted">None yet. Win 3 ranked matches in a row to earn the first one.</p>`);
// The best trophy won in each category.
export const cabinet = (earned) => {
  const best = {};
  for (const id of earned) if (id.startsWith('trophy/')) best[id.slice(7, id.lastIndexOf('-'))] = id;
  const list = Object.values(best);
  return list.length ? html`<div class="shelf">${list.map((id) => html`<figure>${art(id, '', 104)}<figcaption>${itemName(id)}</figcaption></figure>`)}</div>` : html`<p class="muted">None yet. The first trophy comes at 15 points in any category.</p>`;
};
const word = { win: ['Won', 'good'], loss: ['Lost', 'bad'], draw: ['Drew', 'gold'] };
export const historyTable = (h, cards) => (h.rows.length ? html`<div class="table-box"><table><thead><tr><th class="l">Result</th><th class="l">Opponent</th><th>Score</th><th class="l">Category</th><th>Date</th>${cards ? html`<th>Card</th>` : ''}</tr></thead><tbody>${h.rows.map((m) => html`<tr><td class="l">${m.status === 'voided' ? html`<span class="tag">Voided</span>` : html`<span class="tag ${word[m.outcome][1]}">${word[m.outcome][0]}</span>`}</td><td class="l">${m.opponent ? html`<a href="/u/${m.opponent}">${m.opponent}</a>` : 'Deleted player'}<span class="sub">${m.theirCounty}</span></td><td>${m.slug ? html`<a href="/r/${m.slug}">${m.score}–${m.their_score}</a>` : `${m.score}–${m.their_score}`}</td><td class="l">${categoryById(m.category).name}<span class="sub">${m.mode === 'ranked' ? 'Ranked' : 'Friendly'}</span></td><td>${ago(m.at)}</td>${cards ? html`<td>${m.slug && m.status !== 'voided' ? html`<button type="button" class="text-link small-text" data-act="matchCard" data-slug="${m.slug}">Download</button>` : ''}</td>` : ''}</tr>`)}</tbody></table></div>${pager(h)}` : html`<p class="empty">No matches yet.</p>`);
export const verified = (yes) => (yes ? html`<span class="tag good">Verified</span>` : html`<span class="tag">Unverified</span>`);
