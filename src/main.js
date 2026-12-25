import { html, render, $, $$, toast, store, dialog } from './lib/dom.js';
import { signOut, api, hasSession } from './lib/net.js';
import { connect, reconnect, listen, send } from './lib/live.js';
import { state, prefs, loadMe } from './lib/state.js';
import { categoryById } from '../shared/game.js';
import { avatar, figure, flag } from './lib/art.js';
import { DI } from './lib/dash.js';
import { music, play, soundState, toggleSound, toggleMusic, toggleFx } from './lib/sound.js';
import home from './pages/home.js';

const main = $('#main');
const lazy = (load, name = 'default') => async () => (await load())[name];
const boards = () => import('./pages/boards.js'), info = () => import('./pages/info.js');
const ROUTES = [
  [/^\/$/, async () => home],
  [/^\/play$/, lazy(() => import('./pages/play.js'))],
  [/^\/c\/(?<code>[\w-]+)$/, lazy(() => import('./pages/challenge.js'))],
  [/^\/join$/, lazy(() => import('./pages/join.js'))],
  [/^\/me$/, lazy(() => import('./pages/me.js'))],
  [/^\/u\/(?<username>[\w.-]+)$/, lazy(() => import('./pages/player.js'))],
  [/^\/leaderboards$/, lazy(boards, 'counties')],
  [/^\/category\/(?<category>[\w-]+)$/, lazy(boards, 'counties')],
  [/^\/leaderboards\/players$/, lazy(boards, 'playersPage')],
  [/^\/leaderboards\/streaks$/, lazy(boards, 'streaks')],
  [/^\/leaderboards\/hall-of-fame$/, lazy(boards, 'fame')],
  [/^\/daily$/, lazy(() => import('./pages/daily.js'))],
  [/^\/county\/(?<slug>[\w-]+)$/, lazy(boards, 'county')],
  [/^\/r\/(?<slug>\w+)$/, lazy(() => import('./pages/result.js'))],
  [/^\/how-to-play$/, lazy(info, 'howTo')],
  [/^\/donate$/, lazy(() => import('./pages/donate.js'))],
  [/^\/brand$/, lazy(() => import('./pages/brand.js'))],
  [/^\/privacy$/, lazy(info, 'privacy')],
  [/^\/terms$/, lazy(info, 'terms')],
  [/^\/admin$/, lazy(() => import('./pages/admin.js'))],
];
const missing = { title: 'Page not found', render(el) { render(el, html`<div class="narrow page stack"><h1>We could not find that page</h1><p class="muted">The link may be old or mistyped.</p><div><a class="btn primary" href="/">Go to the home page</a></div></div>`); } };

let page = null, turn = 0;
// A page left open since before an update loads itself again, but never during a match or while something is being filled in.
const BUILT = /index-([\w-]+)\.js/.exec(import.meta.url)?.[1];
let stale = false;
// Says whether it is reloading. If it already tried here, the page simply opens as it is.
function renew() { stale = false; try { if (sessionStorage.renewed === location.pathname + BUILT) return false; sessionStorage.renewed = location.pathname + BUILT; } catch { return false; } location.reload(); return true; }
async function show(first) {
  const mine = ++turn;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  let found = missing, params = {};
  try {
    for (const [re, load] of ROUTES) { const m = re.exec(path); if (m) { found = await load(); params = m.groups ?? {}; break; } }
  } catch { if (mine === turn) toast('That page did not load. Check your connection.', { label: 'Try again', run: () => location.reload() }); return; }
  if (mine !== turn) return;
  if (stale && !first && path !== '/play' && renew()) return;
  if (path !== '/play') music(path === '/admin' ? null : /^\/(me|join|u\/|r\/)/.test(path) ? 'savanna' : 'anthem');
  page?.leave?.();
  page = found;
  if (!first) { document.title = `${found.title} | County Battle`; if (path === '/') document.title = "County Battle — Kenya's Smartest County Quiz Game"; }
  $('#links').classList.remove('open');
  $('.menu-btn').setAttribute('aria-expanded', 'false');
  document.body.classList.toggle('in-play', path === '/play');
  $$('#dock a').forEach((a) => (!a.dataset.act && (a.pathname === '/' ? path === '/' : path.startsWith(a.pathname)) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $$('#links a').forEach((a) => (!a.dataset.act && path.startsWith(a.pathname) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  // Never leaves the old page standing after a tap: if the new one needs a moment, it says so.
  const before = main.firstElementChild, slow = first ? 0 : setTimeout(() => { if (mine === turn && main.firstElementChild === before) render(main, html`<div class="wrap page"><p class="loading" role="status">Loading</p></div>`); }, 120);
  try { await found.render(main, params, new URLSearchParams(location.search)); } catch (e) {
    if (mine !== turn) return;
    if (e.status === 404) return missing.render(main);
    console.error(e);
    render(main, html`<div class="narrow page stack"><h1>This page did not load</h1><p class="muted">${e.message}</p><div><button class="btn primary" data-act="reload">Try again</button></div></div>`);
  } finally { clearTimeout(slow); }
}

// Fetches a page's code as soon as a finger lands on its link, so it opens the moment it lifts.
const warm = (e) => { const a = e.target.closest?.('a[href]'); if (a?.origin === location.origin) for (const [re, load] of ROUTES) if (re.test(a.pathname)) { load().then((x) => x.warm?.()).catch(() => {}); break; } };
for (const e of ['pointerover', 'touchstart']) document.addEventListener(e, warm, { passive: true });
(window.requestIdleCallback ?? ((f) => setTimeout(f, 2500)))(() => { if (!navigator.connection?.saveData) { import('./pages/play.js').catch(() => {}); if (hasSession() && location.pathname !== '/me') loadMe().then((me) => me?.profile && import('./pages/me.js').then((x) => x.default.warm())).catch(() => {}); } }, { timeout: 6000 });
if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

export function go(url, { replace } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', url);
  window.dataLayer?.push({ event: 'page_change', page_path: location.pathname });
  scrollTo(0, 0);
  return show().then(() => { if (!replace) main.focus({ preventScroll: true }); });
}
addEventListener('popstate', () => show());

const shared = {
  menu(b) { const open = $('#links').classList.toggle('open'); b.setAttribute('aria-expanded', open); },
  theme() {
    const light = document.documentElement.dataset.theme !== 'light';
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    try { localStorage.setItem('sc.theme', light ? 'light' : 'dark'); } catch { /* storage is off */ }
    paintBar();
  },
  reload: () => location.reload(),
  async logout() { await (await import('./lib/remind.js')).quiet(); signOut(); await loadMe(true); reconnect(); toast('You are logged out.'); await go('/'); },
  // The big Play button on phones uses the last category and level.
  async quickPlay() { const { ensurePlayer } = await import('./lib/guest.js'); if (await ensurePlayer()) await go(`/play?category=${prefs.category}&level=${prefs.difficulty}`); },
  // Makes a private link for one friend, from any page. It uses the last category and level.
  async friend() {
    const { ensurePlayer } = await import('./lib/guest.js');
    if (!(await ensurePlayer())) return;
    const { code } = await api('challenge', { method: 'POST', body: { category: prefs.category, difficulty: prefs.difficulty } });
    await go(`/c/${code}`);
  },
  sound() { toggleSound(); paintSound(); toast(soundState().any ? 'Sound is on.' : 'Everything is muted.'); },
  music() { toggleMusic(); paintSound(); },
  fx() { toggleFx(); paintSound(); },
};
const paintSound = () => {
  const s = soundState(), b = $('.sound-btn');
  b.classList.toggle('muted-sound', !s.any); b.setAttribute('aria-label', s.any ? 'Mute all sound' : 'Turn sound on'); b.title = b.getAttribute('aria-label');
  $$('[data-act=music]').forEach((x) => x.setAttribute('aria-checked', s.music)); $('[data-act=fx]').setAttribute('aria-checked', s.fx);
};
const paintBar = () => { $('meta[name=theme-color]').content = document.documentElement.dataset.theme === 'light' ? '#F2F5EE' : '#080D14'; };

// The account menu opens on hover with a mouse, and on the first tap on a phone.
const OUT = html`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/></svg>`;
document.addEventListener('click', (e) => {
  const box = $('#who-box'), on = e.target.closest('#who');
  if (on && box.classList.contains('in') && !matchMedia('(hover: hover)').matches && !box.classList.contains('open')) { e.preventDefault(); e.stopImmediatePropagation(); box.classList.add('open'); } else box.classList.remove('open');
  $('#who').ariaExpanded = String(box.classList.contains('open'));
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#who-box').classList.remove('open'); if ($('#who-box').contains(document.activeElement)) document.activeElement.blur(); } });

// One listener for every button and link on the site.
document.addEventListener('click', async (e) => {
  if (e.target.closest('button, .btn') && !e.target.closest('.answer')) play('tap', 0.5);
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) {
    const fn = page?.actions?.[b.dataset.act] ?? shared[b.dataset.act];
    if (fn) { if (b.type !== 'checkbox') e.preventDefault(); try { await fn(b, e); } catch (err) { console.error(err); toast(err.message || 'Something went wrong. Try again.'); } return; }
  }
  const a = e.target.closest('a[href]');
  if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin || e.metaKey || e.ctrlKey || e.shiftKey || a.hash && a.pathname === location.pathname) return;
  e.preventDefault();
  go(a.pathname + a.search);
});
document.addEventListener('submit', async (e) => {
  const fn = page?.actions?.[e.target.dataset.submit];
  if (!fn) return;
  e.preventDefault();
  const b = e.submitter;
  if (b) b.disabled = true;
  try { await fn(e.target, e); } catch (err) { toast(err.message || 'Something went wrong. Try again.'); } finally { if (b) b.disabled = false; }
});

// The friend opened the link you sent. One tap starts the match, on any page.
async function friendHere(m) {
  $('#friend-here')?.closest('dialog').close('gone');
  play('match');
  const title = document.title;
  document.title = `${m.from} is here! | County Battle`;
  const r = await dialog(html`<form class="stack" id="friend-here" style="text-align:center"><div style="margin:auto">${figure(m.avatar, 120)}</div><h2>${m.from} accepted your challenge</h2><p class="muted with-flag" style="justify-content:center">${flag(m.county)}${m.county}</p><p>${categoryById(m.category).name}. Ready to play?</p><button class="btn primary big" value="yes">Accept and play</button><button class="text-link" value="no">Not now</button></form>`);
  if (document.title.startsWith(m.from)) document.title = title;
  if (r?.button === 'yes') send({ t: 'accept_friend', code: m.code });
  else if (r?.button === 'no') send({ t: 'decline_friend', code: m.code });
}

document.addEventListener('me', () => {
  const p = state.me?.profile, who = $('#who');
  const email = state.me?.email, name = p?.username ?? email?.split('@')[0], home = p ? '/me' : state.me?.admin ? '/admin' : '/join';
  who.href = name ? home : '/join';
  $('#who-box').classList.toggle('in', !!name);
  $('#who-box').classList.remove('open');
  for (const [k, v] of Object.entries({ 'aria-haspopup': 'true', 'aria-expanded': 'false' })) if (name) who.setAttribute(k, v); else who.removeAttribute(k);
  // Guests have nothing to log out of, so they are offered an account instead.
  render($('#who-menu'), name ? html`<p>${p ? html`<b>${name}</b><small>${p.county}</small>` : html`<b>${email}</b>`}</p><a href="${home}">${DI.grid}My dashboard</a><a href="${p ? `/u/${p.username}` : '/join'}">${DI.person}${p ? 'My profile' : 'Make my player'}</a>${email ? html`<button type="button" data-act="logout">${OUT}Log out</button>` : html`<a href="/join">${DI.card}Save my account</a>`}` : '');
  render($('#dock-me'), html`${p ? avatar(p.avatar, 26) : html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500a7.500 7.500 0 0 1 15 0"/></svg>`}Me`);
  render(who, name ? html`${p ? avatar(p.avatar, 26) : DI.person}<span>${name}</span>` : html`<span>Log in</span>`);
});
listen((m) => {
  if (m.t === 'hello' && BUILT && m.build && m.build !== BUILT) { stale = true; if (!/^\/(play|admin|c\/|join|me)/.test(location.pathname) && !$('dialog')) renew(); }
  if (m.t === 'matched' && location.pathname !== '/play') go('/play');
  if (m.t === 'friend_here') friendHere(m);
  if (m.t === 'friend_left' || m.t === 'matched') $('#friend-here')?.closest('dialog').close('gone');
  if (m.t === 'looking' && !/^\/(play|admin|join|c\/)/.test(location.pathname)) toast(`${m.from} from ${m.county} is looking for an opponent.`, { label: 'Play', run: () => go(`/play?category=${m.category}&level=${m.difficulty}`) });
  if (m.t === 'invited') toast(`${m.from} challenges you to ${categoryById(m.category).name}.`, { label: 'Play', run: () => go(`/c/${m.code}`) });
  if (m.t === 'replaced') toast('County Battle is open in another tab.', { label: 'Use this one', run: () => location.reload() });
  if (m.t === 'restarting') toast('The game server is restarting. You will reconnect in a moment.');
});

paintBar();
paintSound();
show(true);
loadMe().catch(() => {});
connect();
