import { html, render, $, $$, n, toast, dialog, confirmBox, debounce } from '../lib/dom.js';
import { api, download, save, sendCode, useCode, signOut } from '../lib/net.js';
import { reconnect } from '../lib/live.js';
import { state, loadMe } from '../lib/state.js';
import { CATEGORIES, categoryById } from '../../shared/game.js';
import { countyById } from '../../shared/counties.js';
import { avatar } from '../lib/art.js';
import { DI, dashFrame, dashHead, markTab, stat, bars, wireBars, labelCells } from '../lib/dash.js';
import { sudokuGrid } from '../lib/question.js';
import '../styles/play.css';

const GROUPS = (c = {}) => [
  ['Main menu', [['overview', 'Overview', DI.grid], ['players', 'Players', DI.people, c.verifications], ['matches', 'Matches', DI.swords, c.flagged], ['payments', 'Payments', DI.cash]]],
  ['Content', [['questions', 'Questions', DI.help, c.pending], ['generated', 'Generated questions', DI.spark], ['reports', 'Reports and appeals', DI.flag, (c.player_reports ?? 0) + (c.question_reports ?? 0) + (c.appeals ?? 0)]]],
  ['General', [['settings', 'Settings', DI.cog], ['audit', 'Audit log', DI.list]]],
];
const TITLES = { overview: ['Overview', 'Everything happening on County Battle right now.'], players: ['Players', 'Find, verify, rename or suspend a player.'], matches: ['Matches', 'A flag is a reason to look, not proof. Voiding takes back all points from a match.'], payments: ['Payments', 'Donations and website links, paid through Paystack.'], questions: ['Questions', 'Your question bank.'], generated: ['Generated questions', 'Made fresh for each match, with calculated answers. Check that a few read well.'], reports: ['Reports and appeals', 'What players have told you.'], settings: ['Settings', 'Game rules, categories and achievements.'], audit: ['Audit log', 'Every change an admin has made.'] };
let measure = 'matches', overviewRows = [];
let tab = 'overview', f = {}, timer, items = [];
const when = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const cat = (id) => categoryById(id)?.name ?? id;
const post = (path, body = {}, method = 'POST') => api(`admin/${path}`, { method, body });
const opts = (list, v) => list.map(([a, b]) => html`<option value="${a}" ${a === v ? html`selected` : ''}>${b}</option>`);
const CATS = CATEGORIES.map((c) => [c.id, c.name]), LEVELS = ['easy', 'medium', 'hard', 'expert'].map((x) => [x, x[0].toUpperCase() + x.slice(1)]), REVIEW = [['pending', 'Needs review'], ['verified', 'Verified'], ['rejected', 'Rejected']];
const table = (head, rows, none) => (rows.length ? html`<div class="table-box"><table><thead><tr>${head.map((h) => html`<th class="l">${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>` : html`<p class="empty">${none}</p>`);
const td = (x) => html`<td class="l" style="white-space:normal">${x}</td>`;
const pages = (total) => (total > 25 ? html`<div class="pager"><button class="btn small" data-act="page" data-d="-1" ${(f.page ?? 1) === 1 ? html`disabled` : ''}>Previous</button><span class="muted">Page ${f.page ?? 1} of ${Math.ceil(total / 25)}</span><button class="btn small" data-act="page" data-d="1" ${(f.page ?? 1) * 25 >= total ? html`disabled` : ''}>Next</button></div>` : '');

const VIEWS = {
  async overview() {
    const d = await api('admin/overview'), c = d.counts, h = d.health, today = d.days.at(-1), before = d.days.at(-2);
    for (const [id, count] of [['players', c.verifications], ['matches', c.flagged], ['questions', c.pending], ['reports', c.player_reports + c.question_reports + c.appeals]]) { const b = $(`.dash-nav [data-id=${id}]`); if (b) { b.querySelector('b')?.remove(); if (count) b.insertAdjacentHTML('beforeend', `<b>${n(count)}</b>`); } }
    const jobs = [['flagged', 'Flagged matches', 'matches', DI.swords], ['player_reports', 'Player reports', 'reports', DI.flag], ['question_reports', 'Question reports', 'reports', DI.help], ['appeals', 'Appeals', 'reports', DI.people], ['verifications', 'Profiles to verify', 'players', DI.person], ['pending', 'Questions to review', 'questions', DI.list]];
    const date = (x, o) => new Date(`${x}T12:00:00`).toLocaleDateString('en-GB', o), KEY = { matches: 'matches', visitors: 'players online', joined: 'new players' };
    overviewRows = d.days.map((x) => ({ label: date(x.day, { day: 'numeric' }), full: date(x.day, { weekday: 'long', day: 'numeric', month: 'long' }), value: x[measure], more: Object.entries(KEY).filter(([k]) => k !== measure).map(([k, t]) => [t[0].toUpperCase() + t.slice(1), n(x[k])]) }));
    return html`<div class="stats">${stat({ main: true, icon: DI.people, title: 'Online now', sub: `${n(d.live.length)} live match${d.live.length === 1 ? '' : 'es'}, ${n(d.queue.length)} in the queue`, value: n(d.online), chip: `${n(today.visitors)} today`, foot: ['See players', 'players'] })}
        ${stat({ icon: DI.swords, title: 'Matches today', sub: `${n(before.matches)} yesterday`, value: n(today.matches), foot: ['Review matches', 'matches'] })}
        ${stat({ icon: DI.cash, title: 'Money in', sub: `${n(c.gifts)} donation${c.gifts === 1 ? '' : 's'}, ${n(c.sales)} website link${c.sales === 1 ? '' : 's'}`, value: `Ksh ${n(c.income)}`, foot: ['See payments', 'payments'] })}</div>
      <div class="dash-two"><section class="patch stack"><h2>To do</h2><div class="wallet">${jobs.map(([k, t, go, i]) => html`<button type="button" class="wallet-item" data-act="tab" data-id="${go}"><span>${i}${t}</span><b class="num">${n(c[k])}</b><small class="${c[k] ? 'wait' : 'ok'}">${c[k] ? 'Waiting for you' : 'All clear'}</small></button>`)}</div></section>
        <section class="patch stack" id="chart-box"><div class="row between"><div><h2>Last 14 days</h2><p class="chart-total num">${n(overviewRows.reduce((t, r) => t + r.value, 0))}</p></div><div class="pills" role="group" aria-label="Show">${[['matches', 'Matches'], ['joined', 'New players'], ['visitors', 'Online']].map(([id, t]) => html`<button type="button" data-act="measure" data-id="${id}" aria-pressed="${id === measure}">${t}</button>`)}</div></div>${bars(overviewRows, KEY[measure])}</section></div>
      <section class="patch stack"><h2>Live matches</h2>${table(['Players', 'Category', 'Type', 'Stage'], d.live.map((m) => html`<tr>${td(m.players.map((p) => `${p.username} ${p.score}`).join(' v '))}${td(`${cat(m.category)}, ${m.difficulty}`)}${td(m.mode)}${td(m.question ? `Question ${m.question}` : m.state)}</tr>`), 'No matches are being played.')}</section>
      <section class="patch stack"><h2>Matchmaking queue</h2>${table(['Player', 'County', 'Category', 'Waiting'], d.queue.map((q) => html`<tr>${td(q.username)}${td(q.county)}${td(`${cat(q.category)}, ${q.difficulty}`)}${td(`${q.seconds} s`)}</tr>`), 'Nobody is waiting.')}</section>
      <section class="patch stack"><h2>Health</h2><dl class="sum"><div><dt>Players</dt><dd>${n(c.players)}</dd></div><div><dt>Active questions</dt><dd>${n(c.questions)}</dd></div><div><dt>Database reply time</dt><dd>${h.databaseMs} ms</dd></div><div><dt>Database size</dt><dd>${(h.databaseSize / 1048576).toFixed(1)} MB</dd></div><div><dt>Database connections</dt><dd>${h.connections.total} open, ${h.connections.waiting} waiting</dd></div><div><dt>Server memory</dt><dd>${(h.memory / 1048576).toFixed(0)} MB</dd></div><div><dt>Server running for</dt><dd>${Math.floor(h.uptime / 3600)} h ${Math.floor((h.uptime % 3600) / 60)} min</dd></div></dl></section>`;
  },
  async payments() {
    const rows = await api(`admin/payments?${new URLSearchParams(f)}`);
    items = rows;
    return html`<div class="filters"><select class="input" data-f="show" aria-label="Show">${opts([['paid', 'Paid'], ['all', 'All, with unfinished ones']], f.show ?? 'paid')}</select></div>
      <div class="patch stack">${table(['From', 'For', 'Amount', 'Status', 'When', ''], rows.map((r) => html`<tr>${td(r.username ? html`<a href="/u/${r.username}">${r.username}</a>` : r.kind === 'donation' ? 'Donor' : 'Deleted player')}${td(html`<span style="overflow-wrap:anywhere">${r.kind === 'donation' ? 'Donation' : r.website}</span>`)}${td(`Ksh ${n(r.amount)}`)}${td(html`<span class="tag ${{ paid: 'good', failed: 'bad' }[r.status] ?? ''}">${{ paid: 'Paid', failed: 'Failed' }[r.status] ?? 'Not finished'}</span><span class="sub">${r.reference}</span>`)}${td(when(r.at))}<td>${r.kind === 'website' && r.status === 'paid' && r.shown ? html`<button class="btn small danger" data-act="hideSite" data-id="${r.profile_id}">Remove link</button>` : ''}</td></tr>`), 'No payments yet.')}${pages(rows[0]?.total ?? 0)}</div>`;
  },
  async questions() {
    const d = await api(`admin/questions?${new URLSearchParams(f)}`);
    items = d.rows;
    return html`<div class="row"><button class="btn primary small" data-act="newQ">Add question</button><button class="btn small" data-act="importQ">Import</button><button class="btn small" data-act="exportQ" data-id="csv">Export CSV</button><button class="btn small" data-act="exportQ" data-id="json">Export JSON</button></div>
      <div class="filters"><input class="input" type="search" data-f="q" value="${f.q ?? ''}" placeholder="Search questions" aria-label="Search questions"><select class="input" data-f="category" aria-label="Category"><option value="">All categories</option>${opts(CATS, f.category)}</select><select class="input" data-f="status" aria-label="Review status"><option value="">Any status</option>${opts(REVIEW, f.status)}</select></div>
      <div class="patch stack"><div class="row between"><p class="muted">${n(d.total)} questions</p><div class="row"><button class="btn small" data-act="review" data-id="verified">Mark selected verified</button><button class="btn small" data-act="review" data-id="rejected">Reject selected</button></div></div>
      ${table([html`<input type="checkbox" data-act="all" aria-label="Select all">`, 'Question', 'Answers', 'Level', 'Status', ''], d.rows.map((q, i) => html`<tr><td class="l"><input type="checkbox" class="pick" value="${q.id}" aria-label="Select"></td>${td(html`${q.text}<span class="sub">${cat(q.category)}${q.active ? '' : ', switched off'}</span>`)}${td(html`<b class="up">${q.options[q.correct]}</b><span class="sub">${q.options.filter((_, k) => k !== q.correct).join(', ')}</span>`)}${td(q.difficulty)}${td(html`<span class="tag ${{ verified: 'good', rejected: 'bad' }[q.status] ?? ''}">${Object.fromEntries(REVIEW)[q.status]}</span>`)}<td><button class="text-link" data-act="editQ" data-i="${i}">Edit</button></td></tr>`), 'No questions match.')}${pages(d.total)}</div>`;
  },
  async generated() {
    const rows = await api(`admin/questions/generated?${new URLSearchParams(f)}`);
    return html`<div class="filters"><select class="input" data-f="category" aria-label="Category">${opts(CATS, f.category ?? 'math')}</select><select class="input" data-f="difficulty" aria-label="Level">${opts([['standard', 'Standard'], ['advanced', 'Advanced']], f.difficulty)}</select><button class="btn" data-act="again">Make more</button></div>
      <div class="patch"><ol class="review">${rows.map((q) => html`<li class="stack" style="gap:6px"><h3>${q.text}</h3>${q.type === 'sudoku' ? sudokuGrid(q.payload) : ''}<p>${q.options.map((o, i) => html`${i ? ', ' : ''}${i === q.correct ? html`<b class="up">${o}</b>` : o}`)}</p><p class="muted">${q.explanation} ${q.seconds} seconds.</p></li>`)}</ol></div>`;
  },
  async reports() {
    const d = await api('admin/reports');
    const acts = (kind, id, yes, no) => html`<td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap"><button class="btn small" data-act="resolve" data-kind="${kind}" data-id="${id}" data-yes="1">${yes}</button><button class="btn small" data-act="resolve" data-kind="${kind}" data-id="${id}">${no}</button></div></td>`;
    return html`<div class="patch stack"><h2>Appeals</h2>${table(['Player', 'Message', ''], d.appeals.map((a) => html`<tr>${td(html`${a.username}<span class="sub">${a.status}: ${a.reason}</span>`)}${td(a.message)}${acts('appeals', a.id, 'Restore account', 'Decline')}</tr>`), 'No appeals.')}</div>
      <div class="patch stack"><h2>Reported players</h2><p class="muted">To suspend someone, open Players and search for their name. Then mark the report as dealt with.</p>${table(['Player', 'Reason', 'From', ''], d.players.map((r) => html`<tr>${td(html`<a href="/u/${r.reported}">${r.reported}</a>`)}${td(html`${r.reason}<span class="sub">${r.details}</span>`)}${td(html`${r.reporter}<span class="sub">${when(r.at)}</span>`)}${acts('players', r.id, 'Dealt with', 'Dismiss')}</tr>`), 'No reports.')}</div>
      <div class="patch stack"><h2>Reported questions</h2>${table(['Question', 'Reason', 'From', ''], d.questions.map((r) => html`<tr>${td(html`${r.text}<span class="sub">Marked correct: ${r.options[r.correct]}${r.question_id ? '' : '. Generated question.'}</span>`)}${td(html`${r.reason}<span class="sub">${r.details}</span>`)}${td(html`${r.reporter}<span class="sub">${when(r.at)}</span>`)}${acts('questions', r.id, r.question_id ? 'Switch question off' : 'Dealt with', 'Dismiss')}</tr>`), 'No reports.')}</div>`;
  },
  async players() {
    const d = await api(`admin/players?${new URLSearchParams(f)}`);
    items = d.rows;
    return html`<div class="filters"><input class="input" type="search" data-f="q" value="${f.q ?? ''}" placeholder="Search usernames" aria-label="Search usernames"><select class="input" data-f="status" aria-label="Status"><option value="">Any status</option>${opts([['active', 'Active'], ['suspended', 'Suspended'], ['banned', 'Banned']], f.status)}</select><select class="input" data-f="show" aria-label="Show"><option value="">All players</option>${opts([['verify', 'Waiting to be verified']], f.show)}</select></div>
      <div class="patch stack"><p class="muted">${n(d.total)} players</p>${table(['Player', 'Record', 'Social profile', 'Status', ''], d.rows.map((p, i) => html`<tr>${td(html`<a href="/u/${p.username}">${p.username}</a><span class="sub">${p.county}, joined ${when(p.since)}</span>`)}${td(html`${n(p.points)} pts<span class="sub">${p.wins} of ${p.matches} won</span>`)}${td((p.social ?? []).map((s) => html`<a href="${s.url}" target="_blank" rel="noopener nofollow">${s.handle}</a> ${s.verified ? html`<span class="tag good">Verified</span> <button class="text-link small-text" data-act="social" data-id="${s.id}">Remove</button>` : html`<span class="sub">Code ${s.code}${s.requested ? '. Asked to be checked.' : ''}</span><button class="text-link small-text" data-act="social" data-id="${s.id}" data-yes="1">Code is in bio, verify</button>`}`))}${td(html`${p.status === 'active' ? 'Active' : html`<span class="tag bad">${p.status}</span><span class="sub">${p.reason}</span>`}${p.same_device ? html`<span class="sub">${p.same_device} other profile${p.same_device > 1 ? 's' : ''} on the same network and device type</span>` : ''}`)}<td><button class="text-link" data-act="player" data-i="${i}">Manage</button></td></tr>`), 'No players match.')}${pages(d.total)}</div>`;
  },
  async matches() {
    const rows = await api(`admin/matches?${new URLSearchParams({ show: 'flagged', ...f })}`);
    const FLAGS = { very_fast_answers: 'Very fast answers', machine_like_timing: 'Machine-like timing', same_network_and_device: 'Same network and device type' };
    return html`<div class="filters"><select class="input" data-f="show" aria-label="Show">${opts([['flagged', 'Flagged, not reviewed'], ['all', 'All matches']], f.show ?? 'flagged')}</select></div>
      <div class="patch stack">${table(['When', 'Players', 'Category', 'Flags', ''], rows.map((m) => html`<tr>${td(html`${when(m.at)}<span class="sub">${m.mode}, ${m.status}</span>`)}${td(m.players.map((p) => html`<div>${p.username} (${countyById(p.countyId).name}) <b>${p.score}</b><span class="sub">${p.avgMs ? `${(p.avgMs / 1000).toFixed(1)} s average answer` : 'No answers'}</span></div>`))}${td(`${cat(m.category)}, ${m.difficulty}`)}${td(m.flags.map((x) => FLAGS[x] ?? x).join(', ') || 'None')}<td>${['completed', 'abandoned'].includes(m.status) ? html`<div class="row" style="justify-content:flex-end;flex-wrap:nowrap">${m.flags.length && !m.reviewed ? html`<button class="btn small" data-act="clear" data-id="${m.id}">Looks fine</button>` : ''}<button class="btn small danger" data-act="void" data-id="${m.id}">Void</button></div>` : ''}</td></tr>`), 'Nothing to review.')}</div>`;
  },
  async settings() {
    const d = await api('admin/settings');
    const label = (k) => (k[0].toUpperCase() + k.slice(1)).replace(/_/g, ' ');
    return html`<div class="patch stack"><h2>Game settings</h2>${d.config.map((c) => html`<form class="row between" data-submit="config" data-key="${c.key}" data-type="${typeof c.value}"><label for="s-${c.key}" style="flex:1 1 260px"><b>${label(c.key)}</b><span class="muted small-text" style="display:block">${c.description}</span></label><div class="row">${typeof c.value === 'boolean' ? html`<select class="input" style="width:120px" id="s-${c.key}" name="value">${opts([['true', 'On'], ['false', 'Off']], String(c.value))}</select>` : html`<input class="input" style="width:120px" id="s-${c.key}" name="value" type="number" min="0" value="${c.value}">`}<button class="btn small">Save</button></div></form>`)}</div>
      ${[['categories', 'Categories', d.categories], ['achievements', 'Achievements', d.achievements]].map(([kind, title, rows]) => html`<div class="patch stack"><h2>${title}</h2>${rows.map((r) => html`<form class="row" data-submit="thing" data-kind="${kind}" data-id="${r.id}">${kind === 'achievements' ? html`<input class="input" style="flex:1 1 150px;width:auto" name="name" value="${r.name}" aria-label="Name"><span class="muted small-text">${r.threshold} wins</span>` : html`<b style="flex:1 1 150px">${r.name}</b>`}<input class="input" style="flex:3 1 220px;width:auto" name="description" value="${r.description}" aria-label="Description of ${r.name}"><label class="check"><input type="checkbox" name="active" ${r.active ? html`checked` : ''}><span>On</span></label><button class="btn small">Save</button></form>`)}</div>`)}`;
  },
  async audit() {
    const rows = await api(`admin/audit?page=${f.page ?? 1}`);
    return html`<div class="patch stack">${table(['When', 'Admin', 'Action', 'Details'], rows.map((r) => html`<tr>${td(when(r.at))}${td(r.admin ?? 'Unknown')}${td(html`${r.action}<span class="sub">${r.target}</span>`)}${td(html`<span class="small-text muted" style="overflow-wrap:anywhere">${JSON.stringify(r.details).slice(0, 200)}</span>`)}</tr>`), 'Nothing has been logged yet.')}${pages(rows.length === 50 ? 1e4 : (f.page ?? 1) > 1 ? 26 : 0)}</div>`;
  },
};

let turn = 0;
async function draw(quiet) {
  const mine = ++turn;
  const head = dashHead(...TITLES[tab]);
  if (!quiet) render($('#panel'), html`${head}<p class="loading">Loading</p>`);
  const out = await VIEWS[tab]().catch((e) => html`<p class="empty">${e.message}</p>`);
  if (mine !== turn || !$('#panel')) return;
  render($('#panel'), html`${head}${out}`);
  labelCells($('#panel'));
  if (tab === 'overview' && $('#chart-box')) wireBars($('#chart-box'), overviewRows, measure === 'joined' ? 'new players' : measure === 'visitors' ? 'players online' : 'matches');
}
const search = debounce((e) => { f = { ...f, q: e.target.value, page: 1 }; draw(true).then(() => { const i = $('[data-f=q]'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }); }, 350);
const onInput = (e) => { if (e.target.dataset?.f === 'q') search(e); };
const onChange = (e) => { const k = e.target.dataset?.f; if (k && k !== 'q') { f = { ...f, [k]: e.target.value, page: 1 }; draw(true); } };

async function questionForm(q) {
  const wrong = q ? q.options.filter((_, i) => i !== q.correct) : ['', '', ''];
  const field = (name, label, value = '', extra = '') => html`<div class="field"><label for="f-${name}">${label}</label><input class="input" id="f-${name}" name="${name}" value="${value ?? ''}" ${extra}></div>`;
  const r = await dialog(html`<form class="stack"><h2>${q ? 'Edit question' : 'Add question'}</h2><div class="field"><label for="f-text">Question</label><textarea class="input" id="f-text" name="text" rows="2" required maxlength="500">${q?.text ?? ''}</textarea></div>
    ${field('answer', 'Correct answer', q?.options[q.correct], html`required`)}${wrong.map((w, i) => field(`w${i}`, `Wrong answer ${i + 1}`, w, html`required`))}${field('explanation', 'Explanation', q?.explanation)}${field('source', 'Source', q?.source)}
    <div class="filters"><div class="field"><label for="f-c">Category</label><select class="input" id="f-c" name="category">${opts(CATS, q?.category)}</select></div><div class="field"><label for="f-d">Level</label><select class="input" id="f-d" name="difficulty">${opts(LEVELS, q?.difficulty)}</select></div>${field('seconds', 'Seconds', q?.seconds ?? 15, html`type="number" min="5" max="60"`)}</div>
    ${q ? html`<div class="field"><label for="f-s">Review status</label><select class="input" id="f-s" name="status">${opts(REVIEW, q.status)}</select></div><label class="check"><input type="checkbox" name="active" ${q.active ? html`checked` : ''}><span>Use in matches</span></label>` : ''}
    <div class="row"><button class="btn primary">Save</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
  if (!r) return;
  const body = { ...r, type: q?.type, options: [r.answer, r.w0, r.w1, r.w2], correct: 0, active: r.active === 'on' };
  await (q ? post(`questions/${q.id}`, body, 'PUT') : post('questions', body));
  toast('Saved.');
  draw(true);
}

// Nothing on the site links here. People who are not admins only ever see this.
let box, address = '';
function door(step = 'email') {
  const who = state.me?.email;
  render(box, html`<div class="narrow page"><div class="hem"><div class="inner stack-l"><h1>Admin</h1>${who && step === 'email'
    ? html`<p>You are logged in as <b>${who}</b>, which cannot open this page.</p><div class="row"><button class="btn primary" data-act="other">Use another email</button><a class="btn" href="/">Go to the home page</a></div>`
    : step === 'email' ? html`<form class="stack" data-submit="adminEmail" novalidate><div class="field"><label for="admin-email">Email</label><input class="input" id="admin-email" name="email" type="email" autocomplete="email" placeholder="you@example.com"></div><button class="btn primary big">Send code</button></form>`
      : html`<form class="stack" data-submit="adminCode" novalidate><p>We sent a code to <b>${address}</b>.</p><div class="field"><label for="admin-code">Code from the email</label><input class="input code-box" id="admin-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></div><button class="btn primary big">Log in</button><p><button type="button" class="text-link" data-act="other">Use another email</button></p></form>`}</div></div></div>`);
  $('input', box)?.focus();
}

export default {
  title: 'Admin',
  async render(el) {
    await loadMe(true);
    box = el;
    if (!state.me?.admin) return door();
    render(el, dashFrame({ groups: GROUPS(), tab, top: html`<div class="dash-me">${avatar(state.me.profile?.avatar, 52)}<div><b>${state.me.email}</b><button type="button" class="text-link small-text" data-act="leaveAdmin">Log out</button></div></div>` }));
    markTab(tab);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    timer = setInterval(() => { if (tab === 'overview' && document.visibilityState === 'visible' && !$('.chart-tip:not([hidden])') && !$('.chart-table[open]')) draw(true); }, 10000);
    return draw();
  },
  leave() { clearInterval(timer); turn++; document.removeEventListener('input', onInput); document.removeEventListener('change', onChange); },
  actions: {
    async other() { if (state.me?.email) { signOut(); await loadMe(true); reconnect(); } door(); },
    async adminEmail(form) { address = form.email.value.trim(); if (!/^\S+@\S+\.\S+$/.test(address)) { form.email.focus(); return toast('Type your email address.'); } await sendCode(address, true); return door('code'); },
    async adminCode(form) { await useCode(address, form.code.value.trim()); await loadMe(true); reconnect(); await (await import('../main.js')).go('/admin', { replace: true }); },
    async leaveAdmin() { signOut(); await loadMe(true); reconnect(); door(); },
    tab(b) { tab = b.dataset.id; f = {}; markTab(tab); return draw(); },
    measure(b) { measure = b.dataset.id; return draw(true); },
    async hideSite(b) { if (await confirmBox('Remove this website link?', 'It disappears from the profile. The player can add a different address without paying again.', 'Remove link', true)) { await post(`players/${b.dataset.id}/website`); toast('Removed.'); draw(true); } },
    page(b) { f = { ...f, page: (f.page ?? 1) + Number(b.dataset.d) }; return draw(true); },
    again: () => draw(true),
    newQ: () => questionForm(),
    editQ: (b) => questionForm(items[b.dataset.i]),
    all(b) { $$('.pick').forEach((c) => { c.checked = b.checked; }); },
    async review(b) { const ids = $$('.pick:checked').map((c) => c.value); if (!ids.length) return toast('Select some questions first.'); await post('questions/review', { ids, status: b.dataset.id }); toast(`${ids.length} updated.`); return draw(true); },
    async exportQ(b) { const { blob, name } = await download(`admin/questions/export?format=${b.dataset.id}`); save(blob, name); },
    async importQ() {
      const r = await dialog(html`<form class="stack"><h2>Import questions</h2><p class="muted">Use a CSV or JSON file in the same layout as an export. Imported questions start as "Needs review". Questions already in the bank are skipped.</p><input class="input" type="file" name="file" accept=".csv,.json" required aria-label="File"><div class="row"><button class="btn primary">Import</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
      if (!r?.file?.size) return;
      const out = await post('questions/import', { format: /\.csv$/i.test(r.file.name) ? 'csv' : 'json', data: await r.file.text() });
      toast(`${out.added} added, ${out.skipped} already there.`);
      draw(true);
    },
    async resolve(b) { await post(`reports/${b.dataset.kind}/${b.dataset.id}`, { accept: b.dataset.yes === '1' }); toast('Done.'); return draw(true); },
    async social(b) { await post(`social/${b.dataset.id}/verify`, { verified: b.dataset.yes === '1' }); toast('Saved.'); return draw(true); },
    async player(b) {
      const p = items[b.dataset.i];
      const r = await dialog(html`<form class="stack"><h2>${p.username}</h2><div class="field"><label for="u">Username</label><input class="input" id="u" name="username" value="${p.username}"></div><div class="field"><label for="st">Status</label><select class="input" id="st" name="status">${opts([['active', 'Active'], ['suspended', 'Suspended'], ['banned', 'Banned']], p.status)}</select></div><div class="field"><label for="re">Reason (the player sees this)</label><input class="input" id="re" name="reason" value="${p.reason ?? ''}"></div><div class="row"><button class="btn primary">Save</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
      if (!r) return;
      if (r.username !== p.username) await post(`players/${p.id}/rename`, { username: r.username });
      if (r.status !== p.status || (r.reason || null) !== (p.reason || null)) await post(`players/${p.id}/status`, { status: r.status, reason: r.reason });
      toast('Saved.');
      draw(true);
    },
    async clear(b) { await post(`matches/${b.dataset.id}/clear`); return draw(true); },
    async void(b) { if (await confirmBox('Void this match?', 'Both players and their counties lose the points from it. This cannot be undone.', 'Void match', true)) { await post(`matches/${b.dataset.id}/void`); toast('Match voided.'); draw(true); } },
    async config(form) { const v = form.elements.value.value; await post(`settings/config/${form.dataset.key}`, { value: form.dataset.type === 'boolean' ? v === 'true' : Number(v) }, 'PUT'); toast('Saved.'); },
    async thing(form) { await post(`settings/${form.dataset.kind}/${form.dataset.id}`, { name: form.elements.name?.value, description: form.elements.description.value, active: form.elements.active.checked }, 'PUT'); toast('Saved.'); },
  },
};
