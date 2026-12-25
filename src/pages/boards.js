import { html, render, $, n, debounce } from '../lib/dom.js';
import { api } from '../lib/net.js';
import { quick } from '../lib/saved.js';
import { listen } from '../lib/live.js';
import { state, loadMe } from '../lib/state.js';
import { avatar, figure, flag } from '../lib/art.js';
import { ICONS } from '../lib/icons.js';
import { DI } from '../lib/dash.js';
import { COUNTIES } from '../../shared/counties.js';
import { CATEGORIES, categoryById, categoryBySlug } from '../../shared/game.js';

const SCOPES = [['overall', 'Overall'], ...CATEGORIES.map((c) => [c.id, c.name])];
const PERIODS = [['day', 'Today'], ['week', 'This week'], ['month', 'This month'], ['all', 'All time']];
const go = async (...a) => (await import('../main.js')).go(...a);

const TABS = [['/leaderboards', 'Counties'], ['/leaderboards/players', 'Players'], ['/leaderboards/streaks', 'Winning streaks'], ['/leaderboards/hall-of-fame', 'Hall of Fame']];
const pills = (now) => html`<div class="kinds" role="group" aria-label="Category">${SCOPES.map(([id, t]) => html`<button type="button" data-act="scope" data-id="${id}" aria-pressed="${id === (now || 'overall')}">${ICONS[id] ?? DI.rank}${t}</button>`)}</div>`;
// The same top on every ranking: title, search, category, then what to rank.
const top = (at, { title = 'Rankings', scope, search, q, cards } = {}) => html`<div class="rank-top"><h1>${title}</h1>${cards ? html`<button type="button" class="btn small line" data-act="cards">Download JPG</button>` : ''}${search ? html`<label class="find"><span class="sr">${search}</span>${FIND}<input type="search" id="q" data-filter="q" value="${q ?? ''}" placeholder="${search}" autocomplete="off"></label>` : ''}</div>
  ${pills(scope)}<nav class="under" aria-label="Rankings">${TABS.map(([h, t]) => html`<a href="${h}" ${h === at ? html`aria-current="page"` : ''}>${t}</a>`)}</nav>`;
const FIND = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg>`;
// Second, first, third, like on a real podium.
const podium = (list) => (list.length === 3 ? html`<ol class="podium">${[1, 0, 2].map((i) => html`<li class="p${i + 1}" style="order:${[1, 0, 2].indexOf(i)}">${list[i].face}<a href="${list[i].href}">${list[i].name}</a><b class="num">${n(list[i].points)}</b><span class="step">${i + 1}</span></li>`)}</ol>` : '');
const select = (id, label, list, value, first) => html`<div class="field"><label for="${id}">${label}</label><select class="input" id="${id}" data-filter="${id}">${first ? html`<option value="">${first}</option>` : ''}${list.map(([v, t]) => html`<option value="${v}" ${v === value ? html`selected` : ''}>${t}</option>`)}</select></div>`;
const move = (m) => (m > 0 ? html`<span class="up" title="Up ${m} since yesterday">▲ ${m}<span class="sr"> places up</span></span>` : m < 0 ? html`<span class="down" title="Down ${-m} since yesterday">▼ ${-m}<span class="sr"> places down</span></span>` : html`<span class="muted">–</span>`);
export const pager = ({ page, total, size }) => (total > size ? html`<div class="pager"><button class="btn small" data-act="page" data-p="${page - 1}" ${page === 1 ? html`disabled` : ''}>Previous</button><span class="muted num">Page ${page} of ${Math.ceil(total / size)}</span><button class="btn small" data-act="page" data-p="${page + 1}" ${page * size >= total ? html`disabled` : ''}>Next</button></div>` : '');

// Shared behaviour: load, redraw in place when scores change, and keep filters in the address.
function board({ title, shell, load, draw, path, cards }) {
  let off, opts, turn = 0;
  const url = () => { const s = new URLSearchParams(Object.entries(opts).filter(([k, v]) => v && k !== 'fixed' && !(k === 'page' && v === 1))); return s.size ? `?${s}` : ''; };
  const refresh = async () => {
    const mine = ++turn, box = $('#board');
    box?.classList.add('updating');
    try {
      await quick(`b:${location.pathname}${url()}`, () => load(opts), (data) => { if (mine === turn && $('#board')) render($('#board'), draw(data, opts)); });
    } catch (e) { if (mine === turn && $('#board')) render($('#board'), html`<p class="empty">${e.message} <button class="text-link" data-act="reload">Try again</button></p>`); }
    $('#board')?.classList.remove('updating');
  };
  const apply = (change) => { Object.assign(opts, { page: 1 }, change); history.replaceState(null, '', location.pathname + url()); refresh(); };
  const typed = debounce((v) => apply({ q: v.trim() }));
  const onChange = (e) => { const k = e.target.dataset?.filter; if (k && k !== 'q') apply({ [k]: e.target.value }); };
  const onInput = (e) => { if (e.target.dataset?.filter === 'q') typed(e.target.value); };
  return {
    title,
    async render(el, params, q) {
      opts = { ...Object.fromEntries(q), page: Number(q.get('page')) || 1 };
      const head = shell(opts, params);
      if (!head) { const e = new Error('Not found'); e.status = 404; throw e; }
      render(el, html`<div class="wrap page stack-l">${head}<div class="patch" style="min-height:70vh"><div id="board"><p class="loading">Loading</p></div></div></div>`);
      document.addEventListener('change', onChange);
      document.addEventListener('input', onInput);
      off = listen((m) => { if (m.t === 'scores') refresh(); });
      loadMe().catch(() => {});
      await refresh();
    },
    leave() { off?.(); turn++; document.removeEventListener('change', onChange); document.removeEventListener('input', onInput); },
    actions: {
      page(b) { opts.page = Number(b.dataset.p); history.replaceState(null, '', location.pathname + url()); refresh(); scrollTo({ top: 0, behavior: 'smooth' }); },
      period(b) { b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); apply({ period: b.dataset.id === 'all' ? '' : b.dataset.id }); },
      cards: async () => (await import('../lib/rankcards.js')).rankDialog(() => cards(opts), path),
      scope(b) {
        if (path === 'counties') return go(b.dataset.id === 'overall' ? '/leaderboards' : `/category/${categoryById(b.dataset.id).slug}`, { replace: true });
        b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
        return apply({ scope: b.dataset.id === 'overall' ? '' : b.dataset.id });
      },
    },
  };
}
const periods = (now = 'all') => html`<div class="toggle" role="group" aria-label="Period">${PERIODS.map(([id, t]) => html`<button type="button" data-act="period" data-id="${id}" aria-pressed="${id === (now || 'all')}">${t}</button>`)}</div>`;

const about = (scope, period) => `${scope === 'overall' ? 'All categories' : categoryById(scope).name}. ${PERIODS.find(([id]) => id === (period || 'all'))[1]}, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
const COUNTY_PAGE = 10;
let countyScope = 'overall';
export const counties = board({
  title: 'County rankings',
  path: 'counties',
  shell(o, p) {
    const cat = p.category ? categoryBySlug(p.category) : null;
    if (p.category && !cat) return null;
    countyScope = cat?.id ?? 'overall';
    return html`<div class="stack">${top('/leaderboards', { title: cat ? `Smartest county in ${cat.name}` : 'Rankings', scope: countyScope, search: 'Search counties', q: o.q, cards: true })}${periods(o.period)}</div>`;
  },
  async cards(o) {
    const rows = await api(`leaderboard/counties?scope=${countyScope}&period=${o.period || 'all'}`, { auth: false });
    return { title: 'County rankings', sub: about(countyScope, o.period), rows: rows.map(({ rank, name, points }) => ({ rank, name, points })) };
  },
  load: (o) => api(`leaderboard/counties?scope=${countyScope}&period=${o.period || 'all'}`, { auth: false }),
  draw(all, o) {
    const mine = all.find((r) => r.id === state.me?.profile?.countyId), q = (o.q ?? '').toLowerCase(), rows = all.filter((r) => r.name.toLowerCase().includes(q)), best = all.filter((r) => r.points > 0).slice(0, 3);
    const up = mine?.points && all.filter((r) => r.points > mine.points).at(-1);
    return html`${q || o.page > 1 ? '' : podium(best.map((r) => ({ name: r.name, href: `/county/${r.slug}`, points: r.points, face: flag(r.name, true) })))}
    ${mine && !q && o.page === 1 ? html`<p class="yours">${flag(mine.name)}<span><b>${mine.name}</b> ${mine.points ? `is number ${mine.rank} with ${n(mine.points)} points.${up ? ` ${n(up.points - mine.points)} behind ${up.name}.` : ' Top of Kenya.'}` : 'has no points here yet.'}</span><a class="btn small primary" href="/">Play</a></p>` : ''}
    ${rows.length ? '' : html`<p class="empty">No county has that name.</p>`}<div class="table-box"><table><thead><tr><th class="l">Rank</th><th class="l">County</th><th>Points</th><th>Move</th><th>Played</th><th>Won</th><th>Lost</th><th>Drawn</th><th>Win rate</th><th>Accuracy</th><th>Active players</th></tr></thead><tbody>${rows.slice((o.page - 1) * COUNTY_PAGE, o.page * COUNTY_PAGE).map((r) => html`<tr class="${r.rank <= 3 && r.points ? 'top' : ''} ${state.me?.profile?.countyId === r.id ? 'me' : ''}"><td class="l">${r.points ? r.rank : '–'}</td><td class="l"><a class="with-flag" href="/county/${r.slug}">${flag(r.name)}${r.name}</a></td><td class="strong">${n(r.points)}</td><td>${move(r.move)}</td><td>${n(r.matches)}</td><td>${n(r.wins)}</td><td>${n(r.losses)}</td><td>${n(r.draws)}</td><td>${r.matches ? `${r.winRate}%` : '–'}</td><td>${r.matches ? `${r.accuracy}%` : '–'}</td><td>${n(r.active)}</td></tr>`)}</tbody></table></div>${pager({ page: o.page, total: rows.length, size: COUNTY_PAGE })}`;
  },
});

const nothing = html`<p class="empty">No players match that yet. <a class="text-link" href="/">Play a match</a> to get on the board.</p>`;
export const playersPage = board({
  title: 'Player rankings',
  path: 'players',
  async cards(o) {
    const rows = [];
    for (let page = 1; page <= 4; page++) {
      const d = await api(`leaderboard/players?${new URLSearchParams({ scope: o.scope || 'overall', period: o.period || 'all', county: o.county || '', sort: 'points', page })}`, { auth: false });
      rows.push(...d.rows.map((x) => ({ rank: o.county ? x.county_rank : x.rank, name: x.username, sub: `${x.county} County`, points: x.points })));
      if (page * d.size >= d.total) break;
    }
    if (!rows.length) throw new Error('Nobody has scored here yet, so there is nothing to download.');
    return { title: o.county ? `Best of ${COUNTIES.find((c) => c.slug === o.county)?.name}` : 'Top players', sub: about(o.scope || 'overall', o.period), rows };
  },
  shell: (o) => html`<div class="stack">${top('/leaderboards/players', { scope: o.scope, search: 'Search players', q: o.q, cards: true })}${periods(o.period)}
    <div class="filters">${select('county', 'County', [...COUNTIES].sort((a, b) => a.name.localeCompare(b.name)).map((c) => [c.slug, c.name]), o.county, 'All counties')}
    ${select('sort', 'Sort by', [['points', 'Points'], ['wins', 'Wins'], ['winRate', 'Win rate'], ['matches', 'Matches played'], ['streak', 'Current streak'], ['best', 'Best streak']], o.sort ?? 'points')}</div></div>`,
  load: (o) => api(`leaderboard/players?${new URLSearchParams({ scope: o.scope || 'overall', period: o.period || 'all', county: o.county || '', q: o.q || '', sort: o.sort || 'points', page: o.page })}`, { auth: false }),
  draw: (d, o) => (d.rows.length ? html`${o.page === 1 && !o.q && (o.sort ?? 'points') === 'points' ? podium(d.rows.slice(0, 3).map((r) => ({ name: r.username, href: `/u/${r.username}`, points: r.points, face: figure(r.avatar, 92) }))) : ''}<div class="table-box"><table><thead><tr><th class="l">${o.county ? 'County rank' : 'Rank'}</th><th class="l">Player</th><th>Points</th><th>Played</th><th>Won</th><th>Lost</th><th>Drawn</th><th>Win rate</th><th>Streak</th><th>Best streak</th></tr></thead><tbody>${d.rows.map((r) => { const rank = o.county ? r.county_rank : r.rank; return html`<tr class="${rank <= 3 ? 'top' : ''} ${state.me?.profile?.username === r.username ? 'me' : ''}"><td class="l">${rank}</td><td class="l"><span class="face">${avatar(r.avatar, 34)}<span><a href="/u/${r.username}">${r.username}</a><span class="sub with-flag">${flag(r.county)}${r.county}${o.county ? `, #${r.rank} in Kenya` : ''}</span></span></span></td><td class="strong">${n(r.points)}</td><td>${n(r.matches)}</td><td>${n(r.wins)}</td><td>${n(r.losses)}</td><td>${n(r.draws)}</td><td>${r.winRate}%</td><td>${r.streak}</td><td>${r.best}</td></tr>`; })}</tbody></table></div>${pager(d)}` : nothing),
});

export const streaks = board({
  title: 'Winning streaks',
  shell: (o) => html`<div class="stack">${top('/leaderboards/streaks', { scope: o.scope })}<p class="muted">Ranked wins in a row. A loss or a draw ends a streak.</p>
    <div class="filters">${select('type', 'Show', [['current', 'Current streaks'], ['best', 'Longest ever']], o.type ?? 'current')}</div></div>`,
  load: (o) => api(`leaderboard/streaks?${new URLSearchParams({ scope: o.scope || 'overall', type: o.type || 'current', page: o.page })}`, { auth: false }),
  draw: (d) => (d.rows.length ? html`<div class="table-box"><table><thead><tr><th class="l">Rank</th><th class="l">Player</th><th>Current streak</th><th>Best streak</th></tr></thead><tbody>${d.rows.map((r) => html`<tr class="${r.rank <= 3 ? 'top' : ''}"><td class="l">${r.rank}</td><td class="l"><span class="face">${avatar(r.avatar, 34)}<span><a href="/u/${r.username}">${r.username}</a><span class="sub with-flag">${flag(r.county)}${r.county}</span></span></span></td><td class="strong">${r.streak}</td><td>${r.best}</td></tr>`)}</tbody></table></div>${pager(d)}` : html`<p class="empty">No streaks here yet. Win a ranked match to start one.</p>`),
});

const month = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const fame = board({
  title: 'Hall of Fame',
  shell: (o) => html`<div class="stack">${top('/leaderboards/hall-of-fame', { scope: o.scope })}<p class="muted">The best three counties and players of all time, and of every month. A month closes at midnight on its last day.</p></div>`,
  load: (o) => api(`leaderboard/fame?scope=${o.scope || 'overall'}`, { auth: false }),
  draw: (d) => (d.length ? html`<div class="stack-l">${d.map((m) => html`<section class="stack"><h2>${m.month === 'all' ? 'All time' : month(m.month)}</h2><div class="fame"><ol class="mini">${m.counties.map((r) => html`<li><span class="rank num">${r.rank}</span><a class="with-flag" href="/county/${r.slug}">${flag(r.name)}${r.name}</a><b class="num">${n(r.points)}</b></li>`)}</ol><ol class="mini faces">${m.players.map((r) => html`<li><span class="rank num">${r.rank}</span>${avatar(r.avatar, 34)}<span><a href="/u/${r.username}">${r.username}</a><small class="with-flag">${flag(r.county)}${r.county}</small></span><b class="num">${n(r.points)}</b></li>`)}</ol></div></section>`)}</div>` : html`<p class="empty">Nobody has scored here yet. Win a ranked match and your county goes straight in.</p>`),
});

let off;
export const county = {
  title: 'County',
  async render(el, { slug }) {
    const draw = async () => {
      const c = await api(`county/${slug}`, { auth: false }), o = c.overall;
      if (off === null) return;
      document.title = `${c.name} County | County Battle`;
      render(el, html`<div class="wrap page stack-l"><div class="county-head">${flag(c.name, true)}<div><p class="muted">County ${c.code}</p><h1>${c.name}</h1><p class="lead" style="margin:0">${o.points ? `Number ${o.rank} of 47 in Kenya` : 'No points yet. Be the first to score.'}</p></div></div>
        <dl class="tiles"><div><dt>Points</dt><dd>${n(o.points)}</dd></div><div><dt>Played</dt><dd>${n(o.matches)}</dd></div><div><dt>Won</dt><dd>${n(o.wins)}</dd></div><div><dt>Lost</dt><dd>${n(o.losses)}</dd></div><div><dt>Drawn</dt><dd>${n(o.draws)}</dd></div><div><dt>Win rate</dt><dd>${o.winRate}%</dd></div><div><dt>Accuracy</dt><dd>${o.accuracy}%</dd></div></dl>
        <div class="boards" style="padding:0"><div class="patch"><h2>Categories</h2><ol class="mini">${c.categories.map((k) => html`<li><span class="rank num">${k.points ? k.rank : '–'}</span><a href="/category/${categoryById(k.category).slug}">${categoryById(k.category).name}</a><b class="num">${n(k.points)}</b></li>`)}</ol></div>
        <div class="patch"><div class="board-head"><h2>Top players</h2><a class="text-link" href="/leaderboards/players?county=${c.slug}">View All</a></div>${c.players.length ? html`<ol class="mini faces">${c.players.map((p) => html`<li><span class="rank num">${p.county_rank}</span>${avatar(p.avatar, 34)}<a href="/u/${p.username}">${p.username}</a><b class="num">${n(p.points)}</b></li>`)}</ol>` : html`<p class="empty">Nobody from ${c.name} has scored yet.</p>`}</div></div>
        <div><a class="btn primary" href="/">Play for ${c.name}</a></div></div>`);
    };
    off = undefined;
    await draw();
    off = listen((m) => { if (m.t === 'scores') draw().catch(() => {}); });
  },
  leave() { off?.(); off = null; },
};
