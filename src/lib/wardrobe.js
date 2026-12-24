// The "Your look" section in My Stats: the dressed-up character, role badge and up to three trophies.
import { html, render, $, $$, n, toast } from './dom.js';
import { api } from './net.js';
import { art, figure, roleBadge, itemName, ROLES } from './art.js';
import { CATEGORIES } from '../../shared/game.js';
import { TIERS, SHOWCASE_MAX, progress } from '../../shared/showcase.js';

let look, tab = 'trophies';
const TABS = [['trophies', 'Trophies'], ['roles', 'Badge']];
const tile = (kind, id, on, picture, name) => html`<button type="button" class="tile" data-act="wear" data-kind="${kind}" data-id="${id}" aria-pressed="${on}">${picture}<span>${name}</span></button>`;

export const shelf = (list, size = 84) => (list.length ? html`<div class="shelf">${list.map((id) => html`<figure>${art(id, '', size)}<figcaption>${itemName(id)}</figcaption></figure>`)}</div>` : '');

function panel() {
  if (tab === 'roles') return html`<div class="tiles-grid wide-tiles">${tile('role', '', !look.role, html`<span class="none">None</span>`, 'No badge')}${Object.entries(ROLES).map(([k, v]) => tile('role', k, look.role === k, art(`role/${k}`, '', 96), v))}</div><p class="help">Pick what suits you. These badges are for fun and do not prove a job.</p>`;
  const mine = [...look.earned].reverse();
  return html`<p class="muted">Choose up to ${SHOWCASE_MAX} to show at the top of your profile.</p>
    ${mine.length ? html`<div class="tiles-grid">${mine.map((id) => tile('showcase', id, look.showcase.includes(id), art(id, '', 76), itemName(id)))}</div>` : html`<p class="empty">No trophies yet. Your first one comes at 15 points in any category.</p>`}
    <h3>Next to win</h3><ul class="goals">${[['overall', 'All-round'], ...CATEGORIES.map((c) => [c.id, c.name])].map(([scope, name]) => { const p = progress(scope, look.points[scope] ?? 0); return p.next ? html`<li>${art(`trophy/${scope}-${p.next}`, '', 52, 'locked')}<div><b>${name} ${p.next}</b><span class="muted small-text num">${n(look.points[scope] ?? 0)} of ${n(p.target)} points</span><div class="meter" style="margin:6px 0 0"><i style="width:${Math.min(100, ((look.points[scope] ?? 0) / p.target) * 100)}%"></i></div></div></li>` : html`<li>${art(`trophy/${scope}-${TIERS.at(-1)}`, '', 52)}<b>${name}: every trophy won</b></li>`; })}</ul>`;
}
const preview = () => html`${figure(look.avatar, 150)}${look.role ? roleBadge(look.role, 128) : ''}${shelf(look.showcase, 76)}`;

export function wardrobe(profile, player) {
  look = { avatar: profile.avatar, role: profile.role, showcase: player.showcase, earned: player.earned, points: { overall: player.stats.points, ...Object.fromEntries(player.categories.map((c) => [c.id, c.points])) } };
  return html`<section class="patch stack" id="look"><div class="look-preview" id="look-preview">${preview()}</div>
    <div><button type="button" class="btn primary" data-act="dress">Dress your character</button></div>
    <div class="toggle" role="group" aria-label="What to change">${TABS.map(([id, t]) => html`<button type="button" data-act="lookTab" data-id="${id}" aria-pressed="${id === tab}">${t}</button>`)}</div><div class="stack" id="look-panel">${panel()}</div></section>`;
}
export const lookActions = {
  async dress() {
    const { dressDialog } = await import('./dresser.js'), code = await dressDialog(look.avatar);
    if (!code || code === look.avatar) return;
    await api('me', { method: 'PATCH', body: { avatar: code } });
    look.avatar = code;
    const { state } = await import('./state.js');
    state.me.profile.avatar = code;
    render($('#look-preview'), preview());
    $('.dash-me .avatar').src = `/avatar/${code}-face.webp`;
    document.dispatchEvent(new Event('me'));
    toast('Looking good. Saved.');
  },
  lookTab(b) { tab = b.dataset.id; $$('#look .toggle button').forEach((x) => x.setAttribute('aria-pressed', x === b)); render($('#look-panel'), panel()); },
  async wear(b) {
    const { kind, id } = b.dataset;
    const before = { ...look };
    if (kind === 'showcase') {
      if (!look.showcase.includes(id) && look.showcase.length === SHOWCASE_MAX) return toast(`You can show ${SHOWCASE_MAX}. Tap one to take it off first.`);
      look.showcase = look.showcase.includes(id) ? look.showcase.filter((x) => x !== id) : [...look.showcase, id];
    } else look[kind] = id || null;
    const paint = () => { render($('#look-preview'), preview()); $$('#look-panel .tile').forEach((t) => t.setAttribute('aria-pressed', kind === 'showcase' ? look.showcase.includes(t.dataset.id) : (look[kind] ?? '') === t.dataset.id)); };
    paint();
    if (kind === 'role' && id) import('./award.js').then((m) => m.celebrate([`role/${id}`], { [`role/${id}`]: ROLES[id] }));
    try { await api('me', { method: 'PATCH', body: { [kind]: look[kind] } }); } catch (e) { look = before; paint(); throw e; }
    return undefined;
  },
};
