import { html, render, $, $$, n, toast } from '../lib/dom.js';
import { paintNight } from '../lib/night.js';
import { offer, remindActions } from '../lib/remind.js';
import { quick } from '../lib/saved.js';
import { api } from '../lib/net.js';
import { listen } from '../lib/live.js';
import { ensurePlayer } from '../lib/guest.js';
import { state, prefs } from '../lib/state.js';
import { comboBox, wireCombo } from '../lib/combo.js';
import { ICONS, SEND } from '../lib/icons.js';
import { avatar, figure, flag } from '../lib/art.js';
import { profileCard } from '../lib/banner.js';
import { dailyCard } from '../lib/daily.js';
import { randomCharacter } from '../../shared/wardrobe.js';
import { CATEGORIES } from '../../shared/game.js';

let off, onMe, data = JSON.parse(document.getElementById('boot')?.textContent || 'null'); // the server puts the first numbers in the page

const leader = (id) => { const l = data?.leaders[id], c = CATEGORIES.find((x) => x.id === id).name; return l ? html`Leading county in ${c}: <b>${l.county}</b>, ${n(l.points)} points` : data ? html`No county leads ${c} yet. Be the first.` : html`&nbsp;`; };
const levels = [['standard', 'Standard', 'One easy, four hard'], ['advanced', 'Advanced', 'For experts']];

const countyRows = (rows) => (rows.length ? html`<ol class="mini">${rows.map((r) => html`<li><span class="rank num">${r.rank}</span><a class="with-flag" href="/county/${r.slug}">${flag(r.name)}${r.name}</a><b class="num">${n(r.points)}</b><div class="meter"><i style="width:${Math.max(2, (r.points / rows[0].points) * 100)}%"></i></div></li>`)}</ol>` : html`<p class="empty">No ranked matches yet. Win one and your county goes straight to the top.</p>`);
const playerRows = (rows) => (rows.length ? html`<ol class="mini faces">${rows.map((r) => html`<li><span class="rank num">${r.rank}</span>${avatar(r.avatar, 34)}<span><a href="/u/${r.username}">${r.username}</a><small class="with-flag">${flag(r.county)}${r.county}</small></span><b class="num">${n(r.points)}</b></li>`)}</ol>` : html`<p class="empty">Nobody has scored yet. The first name here could be yours.</p>`);

// You against somebody you have not met yet.
let guess;
const meet = () => { const p = state.me?.profile; return html`<div>${figure(p?.avatar ?? (guess ??= randomCharacter()), 104)}<b>${p?.username ?? 'You'}</b><small class="with-flag">${flag(p?.county)}${p?.county ?? 'Your county'}</small></div><em>vs</em><div>${figure(people[0], 104, 'mystery')}<b>A stranger</b><small>Another county</small></div>`; };
const people = [randomCharacter()];

async function refresh(el) {
  data = await api('home', { auth: false });
  if (!el.isConnected || !$('#home-counties')) return;
  render($('#home-counties'), countyRows(data.counties));
  render($('#home-players'), playerRows(data.players));
  render($('#leader'), leader(prefs.category));
}

const daily = () => quick('daily', () => api('daily'), (d) => { if ($('#daily') && d.endsAt > Date.now()) render($('#daily'), dailyCard(d)); }).catch(() => {});

async function begin() {
  if (!prefs.county) { $('#county').focus(); toast('Choose your county first.'); return null; }
  if (!(await ensurePlayer())) return null;
  return (await import('../main.js')).go;
}

export default {
  title: 'County Battle',
  async render(el) {
    render(el, html`<section class="hero wrap">
      <p class="eyebrow">47 Counties. One Champion.</p>
      <h1>Which county is the smartest in <span class="stitched">Kenya?</span></h1>
      <p class="lead">Battle a real person in a five-question quiz and earn points for your county.</p>
      <div id="night" style="margin-top:18px"></div>
      <div class="play hem"><div class="inner">
        <div class="meet" id="meet">${meet()}</div>
        <div class="field"><label for="county">Your county</label>${comboBox(prefs.county, !!state.me?.profile)}<p class="help" id="county-help" ${state.me?.profile ? '' : html`hidden`}>You play for this county. You can change it in <a class="text-link" href="/me">your dashboard</a>.</p></div>
        <div class="field"><p class="label" id="cat-label">Category</p>
          <div class="kinds pick" role="radiogroup" aria-labelledby="cat-label">${CATEGORIES.map((c) => html`<button type="button" class="kind" role="radio" aria-checked="${c.id === prefs.category}" data-act="category" data-id="${c.id}">${ICONS[c.id]}${c.name}</button>`)}</div><p class="help" id="leader">${leader(prefs.category)}</p></div>
        <div class="toggle" role="radiogroup" aria-label="Difficulty">${levels.map(([id, name, sub]) => html`<button type="button" role="radio" aria-checked="${id === prefs.difficulty}" data-act="level" data-id="${id}">${name}<small>${sub}</small></button>`)}</div>
        <div class="stack"><button class="btn primary big" data-act="play">Play a Stranger</button><button class="btn wide friend-btn" data-act="friend">${SEND}<span>Play with a Friend<small>Send a link, and play when they open it</small></span></button></div>
        <p class="help" id="guest-note" style="text-align:center" ${state.me?.profile ? html`hidden` : ''}>No sign-up needed. We give you a name and a character, and you can <a class="text-link" href="/join">make a profile</a> any time.</p>
      </div></div></section>
      <div class="wrap" id="daily"></div>
      <div class="wrap">${offer()}</div>
      <div class="wrap" id="offer" ${state.me?.profile && !state.me.anonymous ? html`hidden` : ''}>${profileCard()}</div>
      <section class="boards wrap" aria-label="Leaderboards">
        <div class="patch"><div class="board-head"><h2>County Leaderboard</h2><a class="text-link" href="/leaderboards">View All</a></div><div id="home-counties">${data ? countyRows(data.counties) : html`<p class="empty">Loading</p>`}</div></div>
        <div class="patch"><div class="board-head"><h2>Individual Leaderboard</h2><a class="text-link" href="/leaderboards/players">View All</a></div><div id="home-players">${data ? playerRows(data.players) : html`<p class="empty">Loading</p>`}</div></div>
      </section>`);
    paintNight();
    wireCombo(el, prefs.county, (id) => { prefs.county = id; });
    onMe = () => { if ($('#meet')) render($('#meet'), meet()); if ($('#offer')) $('#offer').hidden = !!state.me?.profile && !state.me.anonymous; if ($('#guest-note')) $('#guest-note').hidden = !!state.me?.profile; if (state.me?.profile && $('#county-help')) { $('#county').disabled = true; $('#county').value = state.me.profile.county; $('#county-help').hidden = false; } };
    document.addEventListener('me', onMe);
    document.addEventListener('me', daily);
    if (state.loaded) state.loaded.then(daily, daily);
    off = listen((m) => {
      if (m.t === 'scores') refresh(el).catch(() => {});
      if (m.t === 'night') paintNight();
    });
    refresh(el).catch(() => { if (!data && $('#home-counties')) for (const id of ['#home-counties', '#home-players']) render($(id), html`<p class="empty">The leaderboard did not load. <button class="text-link" data-act="reload">Try again</button></p>`); });
  },
  leave() { off?.(); document.removeEventListener('me', onMe); document.removeEventListener('me', daily); },
  actions: {
    ...remindActions,
    category(b) { prefs.category = b.dataset.id; $$('.kind').forEach((c) => c.setAttribute('aria-checked', c === b)); render($('#leader'), leader(prefs.category)); },
    level(b) { prefs.difficulty = b.dataset.id; $$('.toggle [role=radio]').forEach((c) => c.setAttribute('aria-checked', c === b)); },
    async play() { (await begin())?.(`/play?category=${prefs.category}&level=${prefs.difficulty}`); },
  },
};
