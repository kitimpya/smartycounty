import { html, render, $, toast, reportBox } from '../lib/dom.js';
import { api, cfg } from '../lib/net.js';
import { state, prefs, loadMe } from '../lib/state.js';
import { copy } from '../lib/share.js';
import { tiles, overall, categoryTable, badges, cabinet, historyTable, verified } from '../lib/profile.js';
import { avatar, roleBadge } from '../lib/art.js';
import { shelf } from '../lib/wardrobe.js';
import { PLATFORM_NAMES } from '../../shared/social.js';
import { REPORT_PLAYER_REASONS } from '../../shared/game.js';

let p;
const signedIn = async () => { await loadMe(); if (state.me?.profile) return true; (await import('../main.js')).go('/join'); return false; };

export default {
  title: 'Player',
  async render(el, { username }) {
    [p] = await Promise.all([api(`player/${encodeURIComponent(username)}`, { auth: false }), loadMe().catch(() => {})]);
    document.title = `${p.username} from ${p.county} | SmartyCounty`;
    const mine = state.me?.profile?.username === p.username;
    render(el, html`<div class="wrap page stack-l"><div class="row between"><div class="who">${avatar(p.avatar, 124)}<div><h1 style="overflow-wrap:anywhere">${p.username}</h1><p class="row" style="margin-top:8px"><a class="text-link" href="/county/${p.countySlug}">${p.county}</a> ${verified(p.verified)} ${p.online ? html`<span class="tag good">Online now</span>` : ''}</p>
        ${p.social.length ? html`<p class="muted" style="margin-top:8px">${p.social.map((s) => html`<a class="text-link" href="${s.url}" target="_blank" rel="noopener nofollow ugc">${PLATFORM_NAMES[s.platform]} profile</a> ${s.verified ? '' : '(not checked)'}`)}</p>` : ''}</div>${roleBadge(p.role, 132)}</div>
      <div class="row">${mine ? html`<a class="btn" href="/me">Edit my profile</a>` : html`<button class="btn primary" data-act="challenge">Challenge player</button>`}<button class="btn" data-act="share">Share profile</button></div></div>
      ${p.showcase.length ? html`<section class="hem"><div class="inner">${shelf(p.showcase, 116)}</div></section>` : ''}
      ${tiles(p.stats, overall(p))}
      <section class="patch stack"><h2>Trophies</h2>${cabinet(p.earned)}</section>
      <section class="patch stack"><h2>Streak medals</h2>${badges(p.achievements)}</section>
      <section class="patch stack"><h2>Categories</h2>${categoryTable(p)}</section>
      <section class="patch stack"><h2>Match history</h2><div id="history">${historyTable(p.history)}</div></section>
      ${mine ? '' : html`<div><button class="text-link small-text" data-act="report">Report this player</button></div>`}</div>`);
  },
  actions: {
    share: () => (navigator.share ? navigator.share({ title: `${p.username} on SmartyCounty`, url: `${cfg.url}/u/${p.username}` }).catch(() => {}) : copy(`${cfg.url}/u/${p.username}`)),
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
    async page(b) { render($('#history'), historyTable(await api(`player/${encodeURIComponent(p.username)}/matches?page=${b.dataset.p}`, { auth: false }))); },
  },
};
