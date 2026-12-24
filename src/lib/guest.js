// Lets anyone play at once: a guest gets a ready-made name and character. They can register whenever they like.
import { html, dialog, $, $$ } from './dom.js';
import { api, cfg, startSession } from './net.js';
import { signIn } from './live.js';
import { state, prefs, loadMe } from './state.js';
import { COUNTIES } from '../../shared/counties.js';

// The Cloudflare check, only when the site has keys for it. Gives back a token, or null if closed.
export async function humanCheck() {
  if (!cfg.turnstile) return undefined;
  if (!window.turnstile) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = ok; s.onerror = () => no(new Error('The human check did not load. Check your connection.')); document.head.append(s); });
  let token = null, widget;
  const closed = dialog(html`<h2>One quick check</h2><p class="muted">This keeps bots out of the battle.</p><div id="human" style="margin-top:16px;min-height:66px"></div><div class="row"><button type="button" class="btn" data-close>Cancel</button></div>`);
  const box = $$('dialog').at(-1);
  widget = window.turnstile.render($('#human', box), { sitekey: cfg.turnstile, theme: document.documentElement.dataset.theme, callback: (t) => { token = t; setTimeout(() => box.close(), 350); } });
  await closed;
  try { window.turnstile.remove(widget); } catch { /* already gone */ }
  return token;
}
export async function createPlayer(extra = {}) {
  const human = await humanCheck();
  if (human === null) return false;
  await startSession();
  await api('profile', { method: 'POST', body: { countyId: prefs.county, turnstile: human, ...extra } });
  await loadMe(true);
  signIn();
  return true;
}
let busy = null;
// True once there is a player to play as. Asks for a county only if we do not know it.
export const ensurePlayer = () => (busy ??= (async () => {
  await loadMe();
  if (state.me?.profile) return true;
  if (!prefs.county) {
    const r = await dialog(html`<form class="stack"><h2>Which county do you play for?</h2><div class="field"><label for="quick-county">Your county</label><select class="input" id="quick-county" name="county" required><option value="">Choose a county</option>${[...COUNTIES].sort((a, b) => a.name.localeCompare(b.name)).map((c) => html`<option value="${c.id}">${c.name}</option>`)}</select></div><div class="row"><button class="btn primary">Start playing</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
    if (!r?.county) return false;
    prefs.county = Number(r.county);
  }
  return createPlayer();
})().finally(() => { busy = null; }));
