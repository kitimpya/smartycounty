import { html, render, $, n, toast, confirmBox, dialog } from '../lib/dom.js';
import { api, cfg, signOut, hasSession, changes } from '../lib/net.js';
import { saved, keep, forget } from '../lib/saved.js';
import { reconnect } from '../lib/live.js';
import { state, prefs, loadMe } from '../lib/state.js';
import { cardDialog, makeCard, copy } from '../lib/share.js';
import { overall, categoryTable, badges, cabinet, historyTable, verified } from '../lib/profile.js';
import { DI, dashFrame, dashHead, markTab, stat, bars, wireBars, labelCells } from '../lib/dash.js';
import { CATEGORIES } from '../../shared/game.js';
import { progress } from '../../shared/showcase.js';
import { ICONS } from '../lib/icons.js';
import { COUNTIES } from '../../shared/counties.js';
import { avatar, flag } from '../lib/art.js';
import { wardrobe, lookActions } from '../lib/wardrobe.js';
import { remindBox, remindActions, quiet } from '../lib/remind.js';
import { followRow } from '../lib/follow.js';
import { bannerOf, bannerPicker } from '../lib/banner.js';
import { mark } from '../lib/icons.js';
import { PLATFORM_NAMES, WEBSITE_PRICE, siteName } from '../../shared/social.js';

let el, p;
const go = async (...a) => (await import('../main.js')).go(...a);

// Social links ("Follow me" icons) and the paid website link.
function linksBox() {
  const { profile, social, anonymous, websiteSales } = state.me;
  return html`<h2>Follow me links</h2><div class="stack"><p class="muted">Add your social media pages. Each one becomes an icon on your profile that opens your page.</p>
    ${followRow({ username: profile.username, social, website: profile.websitePaid ? profile.website : null })}
    <form class="row" data-submit="social"><label class="sr" for="social-url">Link to your page</label><input class="input" style="flex:1 1 260px" id="social-url" name="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" required placeholder="Paste a link, such as instagram.com/yourname"><button class="btn primary">Add link</button></form><p class="help">X, Facebook, Instagram, TikTok, YouTube and LinkedIn. One of each, and only pages that belong to you.</p>
    ${social.length ? html`<ul class="link-list">${social.map((x) => html`<li>${mark(x.platform)}<span><b>${PLATFORM_NAMES[x.platform]}</b> ${x.handle} ${x.verified ? verified(true) : ''}${x.verified ? '' : html`<small>To get a Verified tag, put the code <b class="num">${x.code}</b> in that page's bio, then ask us to check.</small>`}</span><button class="text-link small-text" data-act="unlink" data-id="${x.platform}">Remove</button></li>`)}</ul>
      ${social.some((x) => !x.verified) ? html`<div><button class="btn" data-act="verify" ${social.every((x) => x.verified || x.requested) ? html`disabled` : ''}>${social.every((x) => x.verified || x.requested) ? 'Waiting for our check' : 'I have added the code'}</button></div>` : ''}
      <label class="check"><input type="checkbox" data-act="toggle" data-key="showSocial" ${profile.showSocial ? html`checked` : ''}><span>Show these icons on my public profile</span></label>` : ''}</div>
    <div class="stack"><h3>Your website</h3>${profile.websitePaid
    ? html`<p class="muted">Paid. Your website shows on your profile. Change it whenever you like.</p><form class="row" data-submit="website"><label class="sr" for="site">Website</label><input class="input" style="flex:1 1 260px" id="site" name="website" inputmode="url" autocapitalize="off" spellcheck="false" value="${profile.website ?? ''}" placeholder="www.yourbusiness.co.ke"><button class="btn">Save website</button></form>`
    : websiteSales ? html`<p class="muted">Show your website or business on your profile for <b>Ksh ${WEBSITE_PRICE}</b>. You pay once, with M-Pesa, Airtel Money or card through Paystack.</p>${anonymous ? html`<p>Log in first, so you never lose what you paid for. <a class="text-link" href="/join">Log in</a></p>` : html`<form class="row" data-submit="buySite"><label class="sr" for="site">Website</label><input class="input" style="flex:1 1 260px" id="site" name="website" inputmode="url" autocapitalize="off" spellcheck="false" required value="${profile.website ?? ''}" placeholder="www.yourbusiness.co.ke"><button class="btn primary">Pay Ksh ${WEBSITE_PRICE}</button></form>`}`
    : html`<p class="muted">Website links are coming soon.</p>`}</div>`;
}
const redrawLinks = async () => { await loadMe(true); if ($('#links-box')) render($('#links-box'), linksBox()); };
// Back from Paystack: ask our server whether the money really arrived.
async function finishPayment(reference) {
  history.replaceState(null, '', '/me');
  toast('Checking your payment.');
  for (let i = 0; i < 8; i++) {
    const { status } = await api('website/confirm', { method: 'POST', body: { reference } });
    if (status === 'paid') { await redrawLinks(); toast(`Paid. ${siteName(state.me.profile.website)} is now on your profile.`); $('#links-box').scrollIntoView({ block: 'center' }); return undefined; }
    if (status === 'failed') return toast('That payment did not go through. You have not been charged for a link. Try again.');
    await new Promise((r) => setTimeout(r, 3000));
    if (!$('#links-box')) return undefined;
  }
  return toast('Paystack has not confirmed the payment yet. Come back to this page in a few minutes.');
}

const TABS = [
  ['Main menu', [['overview', 'Overview', DI.grid], ['look', 'My character', DI.person], ['trophies', 'Trophies', DI.cup], ['matches', 'Matches', DI.swords], ['friends', 'Friends', DI.people]]],
  ['Features', [['cards', 'Share cards', DI.card], ['links', 'Links', DI.link]]],
  ['General', [['settings', 'Settings', DI.cog]]],
];
let friends = [];
const loadFriends = async () => { friends = await api('friends'); };
let tab = 'overview', range = 'week', activity = null;
const day = (d, o) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', o);
function chartRows() {
  const more = (x) => [['Matches', x.matches], ['Won', x.wins]];
  if (range === 'months') return activity.months.map((x) => ({ label: day(x.at, { month: 'short' }), full: day(x.at, { month: 'long', year: 'numeric' }), value: x.points, more: more(x) }));
  return activity.days.slice(range === 'week' ? -7 : -30).map((x) => ({ label: day(x.at, range === 'week' ? { weekday: 'short' } : { day: 'numeric' }), full: day(x.at, { weekday: 'long', day: 'numeric', month: 'long' }), value: x.points, more: more(x) }));
}
const chartBox = () => { const rows = chartRows(); return html`<div class="row between"><div><h2>Points earned</h2><p class="chart-total num">${n(rows.reduce((t, r) => t + r.value, 0))}</p></div><div class="pills" role="group" aria-label="Period">${[['week', '7 days'], ['month', '30 days'], ['months', '7 months']].map(([id, t]) => html`<button type="button" data-act="range" data-id="${id}" aria-pressed="${id === range}">${t}</button>`)}</div></div>${bars(rows, 'points')}`; };

const VIEWS = {
  overview() {
    const { profile, stats } = state.me, streak = overall(p), today = activity.days.at(-1), left = CATEGORIES.map((c) => { const s = p.categories.find((x) => x.id === c.id) ?? { points: 0, wins: 0, matches: 0, winRate: 0 }; return { ...c, ...s, id: c.id, goal: progress(c.id, s.points) }; });
    const best = progress('overall', stats.points);
    return html`${dashHead('Overview', `Playing for ${profile.county}. Here is how you are doing.`, html`<a class="btn primary small" href="/">Play now</a>`)}
      <div class="stats">${stat({ main: true, icon: DI.spark, title: 'My points', sub: best.next ? `${n(best.target - stats.points)} more for the all-round ${best.next}` : 'You have every all-round trophy', value: n(stats.points), chip: today.points ? `+${today.points} today` : '', foot: ['See my trophies', 'trophies'] })}
        ${stat({ icon: DI.rank, title: 'Rank in Kenya', sub: stats.countyRank ? `Number ${n(stats.countyRank)} in ${profile.county}` : 'Play a ranked match to get a rank', value: stats.nationalRank ? `#${n(stats.nationalRank)}` : '–', foot: ['Leaderboards', '/leaderboards/players'] })}
        ${stat({ icon: DI.flame, title: 'Winning streak', sub: `Your best is ${n(streak.best)}`, value: n(streak.current), chip: `${stats.winRate}% won`, foot: ['See my matches', 'matches'] })}</div>
      <div class="dash-two"><section class="patch stack" aria-label="Categories"><h2>My categories</h2><div class="wallet">${left.map((c) => html`<a href="/category/${c.slug}" class="wallet-item"><span>${ICONS[c.id]}${c.name}</span><b class="num">${n(c.points)}</b><small>${c.goal.next ? `${n(c.goal.target - c.points)} to ${c.goal.next}` : 'All trophies won'}</small><div class="meter"><i style="width:${c.goal.next ? Math.min(100, (c.points / c.goal.target) * 100) : 100}%"></i></div></a>`)}</div></section>
        <section class="patch stack" id="chart-box">${chartBox()}</section></div>
      <section class="patch stack"><div class="row between"><h2>Recent matches</h2><button type="button" class="text-link" data-act="tab" data-id="matches">View all</button></div>${historyTable({ ...p.history, total: 0, rows: p.history.rows.slice(0, 5) }, true)}</section>`;
  },
  look: () => html`${dashHead('My character', 'Dress up, then pick the banner, badge and trophies people see first.')}<section class="patch stack"><h2>Banner</h2><p class="muted">It shows at the top of your profile.</p>${bannerPicker(state.me.profile.banner)}</section>${wardrobe(state.me.profile, p)}`,
  friends: () => html`${dashHead('Friends', 'Add players to see how they are doing. Only you can see this list.')}<section class="patch stack"><form class="row" data-submit="addFriend"><label class="sr" for="friend">Username</label><input class="input" style="flex:1 1 220px" id="friend" name="friend" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="40" required placeholder="Your friend's username"><button class="btn primary">Add friend</button></form></section>
    ${friends.length ? html`<ul class="friends">${friends.map((f) => html`<li class="patch"><div class="who">${avatar(f.avatar, 52)}<div><a href="/u/${f.username}"><b>${f.username}</b></a><small class="with-flag">${flag(f.county)}${f.county}</small></div>${f.online ? html`<span class="tag good">Online</span>` : ''}</div><dl><div><dt>Points</dt><dd class="num">${n(f.points)}</dd></div><div><dt>Won</dt><dd class="num">${f.winRate}%</dd></div><div><dt>Streak</dt><dd class="num">${n(f.streak)}</dd></div></dl><div class="row"><button class="btn small" data-act="challengeFriend" data-name="${f.username}">Challenge</button><button class="text-link small-text" data-act="unfollow" data-name="${f.username}">Remove</button></div></li>`)}</ul>` : html`<section class="patch"><p class="empty">No friends here yet. Type a username above, or press Add friend on any player's profile.</p></section>`}`,
  trophies: () => html`${dashHead('Trophies', 'Everything you have won so far.')}<section class="patch stack"><h2>Best in each category</h2>${cabinet(p.earned)}</section><section class="patch stack"><h2>Streak medals</h2>${badges(p.achievements)}</section>`,
  matches: () => html`${dashHead('Matches', 'Your results, newest first.')}<section class="patch stack"><h2>By category</h2>${categoryTable(p, (c) => html`<td><button class="text-link small-text" data-act="catCard" data-id="${c.id}">Get card</button></td>`)}</section><section class="patch stack"><h2>Match history</h2><div id="history">${historyTable(p.history, true)}</div></section>`,
  cards: () => html`${dashHead('Share cards', 'Each card is a JPG you can post anywhere.')}<div class="stats">${[['stats', 'My statistics', DI.grid], ['streak', 'Winning streak', DI.flame], ['national-rank', 'Rank in Kenya', DI.rank], ['county-rank', `Rank in ${state.me.profile.county}`, DI.flag]].map(([k, t, i]) => html`<button type="button" class="card-pick" data-act="card" data-kind="${k}"><span class="stat-icon">${i}</span><b>${t}</b><small>Make the card</small></button>`)}</div>`,
  links: () => html`${dashHead('Links', 'Let people follow you and find your business.')}<section class="patch stack-l" id="links-box">${linksBox()}</section>`,
  settings() {
    const { profile, email, anonymous, countyChangeDays } = state.me;
    return html`${dashHead('Settings', anonymous ? 'You are playing as a guest.' : `Logged in as ${email}.`)}
      <section class="patch stack-l"><form class="field" data-submit="rename"><label for="username">Username</label><div class="row"><input class="input" style="flex:1 1 200px;width:auto" id="username" name="username" maxlength="20" autocapitalize="off" spellcheck="false" value="${profile.username}"><button class="btn">Save</button></div><p class="help">3 to 20 letters or numbers. Links to your old name stop working.</p></form>
      <div class="field"><label for="change">County</label><div class="row"><select class="input" style="flex:1 1 200px;width:auto" id="change">${[...COUNTIES].sort((a, b) => a.name.localeCompare(b.name)).map((c) => html`<option value="${c.id}" ${c.id === profile.countyId ? html`selected` : ''}>${c.name}</option>`)}</select><button class="btn" data-act="county">Change county</button></div><p class="help">Once you have played a ranked match you can change county every ${countyChangeDays} days. Points you have earned stay with the old county.</p></div></section>
      ${remindBox()}
      <section class="patch stack"><h2>Account</h2><div class="row"><button class="btn" data-act="share">Copy my profile link</button>${anonymous ? html`<a class="btn primary" href="/join">Make my profile</a>` : html`<button class="btn" data-act="out">Log out</button>`}<button class="btn danger" data-act="remove">Delete my account</button></div></section>`;
  },
};
function paint() {
  const panel = $('#panel');
  if (!panel) return;
  render(panel, VIEWS[tab]());
  labelCells(panel);
  if (tab === 'overview') wireBars($('#chart-box'), chartRows(), 'points');
}
// Everything on this page comes in one answer. A tap that starts early and the page itself share the same one.
let flight = null, on = false;
const ask = () => { if (!flight || flight.n !== changes.n || Date.now() - flight.at > 4000) { const f = flight = { n: changes.n, at: Date.now() }; f.got = api('me/dash').then((d) => { if (d.player && f.n === changes.n) keep('dash', d); return d; }, (e) => { if (flight === f) flight = null; throw e; }); } return flight.got; };
const use = (d) => { state.me = d.me; p = d.player; activity = d.activity; };
const typing = () => el.contains(document.activeElement) && document.activeElement.matches('input,textarea,select');
async function refresh({ quiet } = {}) {
  const n = changes.n, d = await ask();
  if (n !== changes.n) return refresh({ quiet }); // something was saved meanwhile, so this answer is already old
  if (!d.me?.profile) { state.me = d.me; if (on) await go('/join', { replace: true }); return undefined; }
  const same = p && JSON.stringify([state.me, p, activity]) === JSON.stringify([d.me, d.player, d.activity]);
  use(d);
  document.dispatchEvent(new Event('me'));
  if (on && !(quiet && (same || typing()))) draw();
  return undefined;
}

function draw() {
  const { profile, anonymous, appeal, websiteSales } = state.me;
  if (profile.status !== 'active') {
    render(el, html`<div class="narrow page stack-l"><section class="patch stack"><h1 style="font-size:1.8rem" class="error">Your account is ${profile.status}</h1><p>${profile.reason}</p>${appeal?.status === 'open' ? html`<p class="muted">We have your appeal and will reply here.</p>` : html`${appeal?.status === 'declined' ? html`<p class="muted">Your last appeal was declined. You can send another.</p>` : ''}<form class="stack" data-submit="appeal"><div class="field"><label for="message">Appeal this decision</label><textarea class="input" id="message" name="message" rows="4" required minlength="10" maxlength="2000" placeholder="Tell us what happened"></textarea></div><div><button class="btn primary">Send appeal</button></div></form>`}</section><div class="row">${anonymous ? '' : html`<button class="btn" data-act="out">Log out</button>`}<button class="btn danger" data-act="remove">Delete my account</button></div></div>`);
    return;
  }
  const promo = anonymous ? html`<h3>Make your player profile</h3><p>Save your stats on every device. Free, takes 10 seconds.</p><a class="btn primary small" href="/join">Make my profile</a>`
    : !profile.websitePaid && websiteSales ? html`<h3>Show your website</h3><p>Put your business on your profile for Ksh ${WEBSITE_PRICE}, paid once.</p><button type="button" class="btn primary small" data-act="tab" data-id="links">Add website</button>` : '';
  render(el, dashFrame({ groups: TABS, tab, promo,
    top: html`<div class="dash-banner ${bannerOf(profile.banner)}"></div><div class="dash-me who">${avatar(profile.avatar, 52)}<div><b>${profile.username}</b><a href="/u/${profile.username}">View my profile</a></div></div>` }));
  paint();
  markTab(tab);
}

export default {
  title: 'My dashboard',
  async render(root, _, q) {
    el = root; on = true;
    if (!hasSession()) return go('/join', { replace: true });
    const reference = q.get('reference') ?? q.get('trxref'), last = saved('dash')?.data;
    tab = reference ? 'links' : 'overview';
    if (last) { use(last); draw(); }
    const fresh = refresh({ quiet: !!last });
    if (!last) await fresh; else fresh.catch((e) => { if (e.status === 401) { forget(); state.me = null; go('/join', { replace: true }); } });
    if (reference && $('#links-box')) finishPayment(reference).catch((e) => toast(e.message));
    return undefined;
  },
  warm: () => { if (hasSession() && !(saved('dash')?.at > Date.now() - 20000)) ask().catch(() => {}); },
  leave() { on = false; if (p && hasSession() && p.username === state.me?.profile?.username) keep('dash', { me: state.me, player: p, activity }); },
  actions: {
    ...lookActions,
    ...remindActions,
    async tab(b) {
      tab = b.dataset.id;
      if (tab === 'friends') await loadFriends();
      paint(); markTab(tab);
      const top = $('.dash').getBoundingClientRect().top + scrollY - 90;
      if (scrollY > top) scrollTo(0, Math.max(0, top));
      return undefined;
    },
    range(b) { range = b.dataset.id; render($('#chart-box'), chartBox()); labelCells($('#chart-box')); wireBars($('#chart-box'), chartRows(), 'points'); $(`#chart-box [data-id=${range}]`).focus(); },
    async rename(form) { await api('me', { method: 'PATCH', body: { username: form.username.value.trim() } }); await refresh(); toast('Saved.'); },
    share: () => copy(`${cfg.url}/u/${state.me.profile.username}`),
    matchCard: (b) => cardDialog(() => api(`result/${b.dataset.slug}`)),
    card: (b) => cardDialog(makeCard(b.dataset.kind)),
    async catCard(b) { const r = await dialog(html`<form class="stack"><h2>Which card?</h2><button class="btn wide" value="category-rank">Category rank</button><button class="btn wide" value="category-streak">Category winning streak</button><button type="button" class="text-link" data-close>Cancel</button></form>`); if (r?.button) await cardDialog(makeCard(r.button, b.dataset.id)); },
    async county() { const id = Number($('#change').value); if (id === state.me.profile.countyId) return toast('That is already your county.'); await api('me', { method: 'PATCH', body: { countyId: id } }); await refresh(); return toast(`You now play for ${state.me.profile.county}.`); },
    async toggle(b) { const on = b.checked; try { await api('me', { method: 'PATCH', body: { [b.dataset.key]: on } }); } catch (e) { b.checked = !on; throw e; } toast('Saved.'); },
    async banner(b) { await api('me', { method: 'PATCH', body: { banner: b.dataset.id } }); state.me.profile.banner = b.dataset.id; b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', x === b)); $('.dash-banner').className = `dash-banner ${bannerOf(b.dataset.id)}`; toast('Banner saved.'); },
    async addFriend(form) { const { username } = await api(`friends/${encodeURIComponent(form.friend.value.trim())}`, { method: 'PUT' }); await loadFriends(); paint(); toast(`${username} added.`); },
    async unfollow(b) { await api(`friends/${encodeURIComponent(b.dataset.name)}`, { method: 'DELETE' }); await loadFriends(); paint(); toast(`${b.dataset.name} removed.`); },
    async challengeFriend(b) { const r = await api('challenge', { method: 'POST', body: { category: prefs.category, difficulty: prefs.difficulty, opponent: b.dataset.name } }); toast(r.delivered ? `${b.dataset.name} has been invited.` : `${b.dataset.name} is offline. Send them the link.`); return go(`/c/${r.code}`); },
    async social(form) { const r = await api('me/social', { method: 'PUT', body: { url: form.url.value } }); await redrawLinks(); toast(`${r.name} added.`); },
    async unlink(b) { await api(`me/social/${b.dataset.id}`, { method: 'DELETE' }); await redrawLinks(); toast('Removed.'); },
    async website(form) { await api('me', { method: 'PATCH', body: { website: form.website.value.trim() } }); await redrawLinks(); toast('Saved.'); },
    async buySite(form) { const { url } = await api('website/pay', { method: 'POST', body: { website: form.website.value } }); location.assign(url); },
    async verify(b) { await api('me/verify', { method: 'POST', body: {} }); b.disabled = true; b.textContent = 'Waiting for our check'; toast('Thank you. We will check your bio soon.'); },
    async appeal(form) { await api('appeal', { method: 'POST', body: { message: form.message.value } }); await refresh(); },
    async out() { await quiet(); signOut(); await loadMe(true); reconnect(); go('/'); },
    async remove() { if (!(await confirmBox('Delete your account?', 'Your username, social link, email and shared results are removed for good. The points you earned stay with your county, without your name. This cannot be undone.', 'Delete my account', true))) return; await api('me', { method: 'DELETE' }); quiet(); signOut(); forget(); await loadMe(true); reconnect(); await go('/'); toast('Your account has been deleted.'); },
    async page(b) { render($('#history'), historyTable(await api(`player/${encodeURIComponent(p.username)}/matches?page=${b.dataset.p}`), true)); labelCells($('#history')); },
  },
};
