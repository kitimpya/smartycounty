import { html, render, $, toast, confirmBox, dialog } from '../lib/dom.js';
import { api, cfg, linkEmail, signOut } from '../lib/net.js';
import { reconnect } from '../lib/live.js';
import { state, loadMe } from '../lib/state.js';
import { cardDialog, makeCard, copy } from '../lib/share.js';
import { tiles, overall, categoryTable, badges, historyTable, verified } from '../lib/profile.js';
import { COUNTIES } from '../../shared/counties.js';
import { avatar } from '../lib/art.js';
import { wardrobe, lookActions } from '../lib/wardrobe.js';
import { PLATFORM_NAMES } from '../../shared/social.js';

let el, p;
const go = async (...a) => (await import('../main.js')).go(...a);

async function draw() {
  const { profile, social, stats, email, anonymous, admin, appeal, countyChangeDays } = state.me;
  p = profile.status === 'active' ? await api(`player/${encodeURIComponent(profile.username)}`) : null;
  const s = social[0];
  render(el, html`<div class="wrap page stack-l">
    <div class="row between"><div class="who">${avatar(profile.avatar, 84)}<div><h1 style="overflow-wrap:anywhere">${profile.username}</h1><p class="row" style="margin-top:8px"><a class="text-link" href="/county/${profile.countySlug}">${profile.county}</a> ${verified(social.some((x) => x.verified))}</p></div></div>
      <div class="row">${admin ? html`<a class="btn" href="/admin">Admin</a>` : ''}<button class="btn" data-act="share">Share profile</button><a class="btn primary" href="/">Play</a></div></div>
    ${profile.status !== 'active' ? html`<section class="patch stack"><h2 class="error">Your account is ${profile.status}</h2><p>${profile.reason}</p>${appeal?.status === 'open' ? html`<p class="muted">We have your appeal and will reply here.</p>` : html`${appeal?.status === 'declined' ? html`<p class="muted">Your last appeal was declined. You can send another.</p>` : ''}<form class="stack" data-submit="appeal"><div class="field"><label for="message">Appeal this decision</label><textarea class="input" id="message" name="message" rows="4" required minlength="10" maxlength="2000" placeholder="Tell us what happened"></textarea></div><div><button class="btn primary">Send appeal</button></div></form>`}</section>` : ''}
    ${anonymous ? html`<section class="hem"><div class="inner stack"><h2>Keep your profile safe</h2><p class="muted">Your profile only exists in this browser. Link an email and you can get it back on any phone or computer.</p><form class="row" data-submit="email"><label class="sr" for="email">Email</label><input class="input" style="flex:1 1 240px" id="email" name="email" type="email" autocomplete="email" required placeholder="Your email"><button class="btn primary">Link email</button></form></div></section>` : ''}
    ${p ? html`${tiles(stats, overall(p))}
    ${wardrobe(profile, p)}
    <section class="patch stack"><h2>Streak medals</h2>${badges(p.achievements)}</section>
    <section class="patch stack"><h2>Categories</h2>${categoryTable(p, (c) => html`<td><button class="text-link small-text" data-act="catCard" data-id="${c.id}">Get card</button></td>`)}</section>
    <section class="patch stack"><h2>Cards to share</h2><p class="muted">Each card has a link that proves the numbers are real.</p><div class="row">${[['stats', 'My statistics'], ['streak', 'Winning streak'], ['national-rank', 'Rank in Kenya'], ['county-rank', `Rank in ${profile.county}`]].map(([k, t]) => html`<button class="btn" data-act="card" data-kind="${k}">${t}</button>`)}</div></section>
    <section class="patch stack"><h2>Match history</h2><div id="history">${historyTable(p.history)}</div></section>
    <section class="patch stack-l"><h2>Settings</h2>
      <div class="field"><label for="change">County</label><div class="row"><select class="input" style="flex:1 1 220px;width:auto" id="change">${[...COUNTIES].sort((a, b) => a.name.localeCompare(b.name)).map((c) => html`<option value="${c.id}" ${c.id === profile.countyId ? html`selected` : ''}>${c.name}</option>`)}</select><button class="btn" data-act="county">Change county</button></div><p class="help">Once you have played a ranked match you can change county every ${countyChangeDays} days. Points you have earned stay with the old county.</p></div>
      ${s ? html`<div class="stack"><h3>Social profile</h3><p><a class="text-link" href="${s.url}" target="_blank" rel="noopener">${s.handle}</a> on ${PLATFORM_NAMES[s.platform]} ${verified(s.verified)}</p>${s.verified ? '' : html`<p class="muted">To prove this account is yours, put the code <b class="num" style="color:var(--text)">${s.code}</b> in its bio, then ask us to check. You can remove it afterwards.</p><div><button class="btn" data-act="verify" ${s.requested ? html`disabled` : ''}>${s.requested ? 'Waiting for our check' : 'I have added the code'}</button></div>`}</div>` : ''}
      <label class="check"><input type="checkbox" data-act="toggle" data-key="showSocial" ${profile.showSocial ? html`checked` : ''}><span>Show my social link on my public profile</span></label>
      <label class="check"><input type="checkbox" data-act="toggle" data-key="allowIndexing" ${profile.allowIndexing ? html`checked` : ''}><span>Let Google and other search engines list my profile</span></label></section>` : ''}
    <section class="patch stack"><h2>Account</h2><p class="muted">${anonymous ? 'No email linked.' : `Signed in as ${email}.`}</p><div class="row">${anonymous ? '' : html`<button class="btn" data-act="out">Sign out</button>`}<button class="btn danger" data-act="remove">Delete my account</button></div></section></div>`);
}

export default {
  title: 'My stats',
  async render(root) {
    el = root;
    await loadMe(true);
    if (!state.me?.profile) return go('/join', { replace: true });
    return draw();
  },
  actions: {
    ...lookActions,
    share: () => copy(`${cfg.url}/u/${state.me.profile.username}`),
    card: (b) => cardDialog(makeCard(b.dataset.kind)),
    async catCard(b) { const r = await dialog(html`<form class="stack"><h2>Which card?</h2><button class="btn wide" value="category-rank">Category rank</button><button class="btn wide" value="category-streak">Category winning streak</button><button type="button" class="text-link" data-close>Cancel</button></form>`); if (r?.button) await cardDialog(makeCard(r.button, b.dataset.id)); },
    async county() { const id = Number($('#change').value); if (id === state.me.profile.countyId) return toast('That is already your county.'); await api('me', { method: 'PATCH', body: { countyId: id } }); await loadMe(true); await draw(); return toast(`You now play for ${state.me.profile.county}.`); },
    async toggle(b) { const on = b.checked; try { await api('me', { method: 'PATCH', body: { [b.dataset.key]: on } }); } catch (e) { b.checked = !on; throw e; } toast('Saved.'); },
    async verify(b) { await api('me/verify', { method: 'POST', body: {} }); b.disabled = true; b.textContent = 'Waiting for our check'; toast('Thank you. We will check your bio soon.'); },
    async email(form) { await linkEmail(form.email.value.trim()); render(form, html`<p>We have sent a link to <b>${form.email.value}</b>. Open it on this device to finish.</p>`); },
    async appeal(form) { await api('appeal', { method: 'POST', body: { message: form.message.value } }); await loadMe(true); await draw(); },
    async out() { signOut(); await loadMe(true); reconnect(); go('/'); },
    async remove() { if (!(await confirmBox('Delete your account?', 'Your username, social link, email and shared results are removed for good. The points you earned stay with your county, without your name. This cannot be undone.', 'Delete my account', true))) return; await api('me', { method: 'DELETE' }); signOut(); await loadMe(true); reconnect(); await go('/'); toast('Your account has been deleted.'); },
    async page(b) { render($('#history'), historyTable(await api(`player/${encodeURIComponent(p.username)}/matches?page=${b.dataset.p}`))); },
  },
};
