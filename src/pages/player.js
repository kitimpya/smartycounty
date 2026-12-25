import { html, render, $, toast, reportBox } from '../lib/dom.js';
import { api, cfg, hasSession } from '../lib/net.js';
import { quick } from '../lib/saved.js';
import { state, prefs, loadMe } from '../lib/state.js';
import { copy } from '../lib/share.js';
import { labelCells } from '../lib/dash.js';
import { tiles, overall, categoryTable, badges, cabinet, historyTable, verified } from '../lib/profile.js';
import { figure, flag, roleBadge } from '../lib/art.js';
import { ensurePlayer } from '../lib/guest.js';
import { followRow, followButton, followDialog } from '../lib/follow.js';
import { shelf } from '../lib/wardrobe.js';
import { bannerOf } from '../lib/banner.js';
import { REPORT_PLAYER_REASONS } from '../../shared/game.js';

let p, friend = false, turn = 0;
const friendText = () => (friend ? 'Remove friend' : 'Add friend');
const signedIn = ensurePlayer;

export default {
  title: 'Player',
  async render(el, { username }) {
    const mineNow = ++turn, name = encodeURIComponent(username);
    await quick(`u:${username.toLowerCase()}`, async () => {
      const [player, , known] = await Promise.all([api(`player/${name}`, { auth: false }), loadMe().catch(() => {}), hasSession() ? api(`friends/${name}`).catch(() => null) : null]);
      return { player, friend: known?.friend ?? false };
    }, (d) => { if (mineNow === turn) this.paint(el, d); });
  },
  leave() { turn++; },
  paint(el, d) {
    p = d.player;
    document.title = `${p.username} from ${p.county} | County Battle`;
    const mine = state.me?.profile?.username === p.username;
    friend = !mine && d.friend;
    render(el, html`<div class="wrap page stack-l"><div class="banner ${bannerOf(p.banner)}"></div><div class="row between under-banner"><div class="who">${figure(p.avatar, 150)}<div><h1 style="overflow-wrap:anywhere">${p.username}</h1><p class="row" style="margin-top:8px"><a class="text-link with-flag" href="/county/${p.countySlug}">${flag(p.county)}${p.county}</a> ${verified(p.verified)} ${p.online ? html`<span class="tag good">Online now</span>` : ''}</p>
        ${followRow(p)}</div>${roleBadge(p.role, 132)}</div>
      <div class="row">${mine ? html`<a class="btn" href="/me">Edit my profile</a>` : html`${followButton(p)}<button class="btn ${p.social.length ? '' : 'primary'}" data-act="challenge">Challenge</button><button class="btn" data-act="friend" aria-pressed="${friend}">${friendText()}</button>`}<button class="btn" data-act="share">Share</button></div></div>
      ${p.showcase.length ? html`<section class="hem"><div class="inner">${shelf(p.showcase, 116)}</div></section>` : ''}
      ${tiles(p.stats, overall(p))}
      <section class="patch stack"><h2>Trophies</h2>${cabinet(p.earned)}</section>
      <section class="patch stack"><h2>Streak medals</h2>${badges(p.achievements)}</section>
      <section class="patch stack"><h2>Categories</h2>${categoryTable(p)}</section>
      <section class="patch stack"><h2>Match history</h2><div id="history">${historyTable(p.history)}</div></section>
      ${mine ? '' : html`<div><button class="text-link small-text" data-act="report">Report this player</button></div>`}</div>`);
    labelCells($('#history'));
  },
  actions: {
    followOn: () => followDialog(p),
    async friend(b) {
      if (!(await signedIn())) return;
      await api(`friends/${encodeURIComponent(p.username)}`, { method: friend ? 'DELETE' : 'PUT' });
      friend = !friend;
      b.textContent = friendText(); b.setAttribute('aria-pressed', friend);
      toast(friend ? `${p.username} is in your friends. See their stats in your dashboard.` : `${p.username} is no longer in your friends.`);
    },
    share: () => (navigator.share ? navigator.share({ title: `${p.username} on County Battle`, url: `${cfg.url}/u/${p.username}` }).catch(() => {}) : copy(`${cfg.url}/u/${p.username}`)),
    async challenge() {
      if (!(await signedIn())) return;
      const r = await api('challenge', { method: 'POST', body: { category: prefs.category, difficulty: prefs.difficulty, opponent: p.username } });
      toast(r.delivered ? `${p.username} has been invited.` : `${p.username} is offline. Send them the link.`);
      (await import('../main.js')).go(`/c/${r.code}`);
    },
    async report() {
      if (!(await signedIn())) return;
      const r = await reportBox(`Report ${p.username}`, REPORT_PLAYER_REASONS);
      if (!r) return;
      await api('report/player', { method: 'POST', body: { username: p.username, reason: r.reason, details: r.details } });
      toast('Thank you. A moderator will look at this.');
    },
    async page(b) { render($('#history'), historyTable(await api(`player/${encodeURIComponent(p.username)}/matches?page=${b.dataset.p}`, { auth: false }))); labelCells($('#history')); },
  },
};
