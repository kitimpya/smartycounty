// Make a profile, or log in. Both use one email code, so there is no password to remember.
import { html, render, $, $$, toast } from '../lib/dom.js';
import { api, sendCode, useCode } from '../lib/net.js';
import { reconnect } from '../lib/live.js';
import { state, prefs, loadMe } from '../lib/state.js';
import { avatar, figure } from '../lib/art.js';
import { bannerPicker, bannerOf } from '../lib/banner.js';
import { comboBox, wireCombo } from '../lib/combo.js';
import { createPlayer } from '../lib/guest.js';
import { CHARACTERS, randomCharacter } from '../../shared/wardrobe.js';

let look, banner, address = '', root;
const pick = () => { render($('#my-look'), figure(look, 130)); $$('.faces-row button').forEach((x) => x.setAttribute('aria-checked', x.dataset.id === look)); };
const people = Array.from({ length: Math.max(CHARACTERS.him.length, CHARACTERS.her.length) }, (_, i) => [CHARACTERS.him[i], CHARACTERS.her[i]]).flat().filter(Boolean);
const goodEmail = (v) => /^\S+@\S+\.\S+$/.test(v);

function askCode() {
  render(root, html`<div class="narrow page stack-l"><div class="hem"><form class="inner stack" data-submit="code" novalidate style="text-align:center"><h1>Check your email</h1>
    <p>We sent a message to <b>${address}</b>. Type the code from it here, or press the button inside it.</p>
    <div class="field"><label class="sr" for="code">Code from the email</label><input class="input code-box" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="000000"></div>
    <button class="btn primary big">Log in</button><p class="help">Nothing there after a minute? Look in spam, or <button type="button" class="text-link" data-act="again">send it again</button>.</p>
    <p><a class="text-link" href="/">Play while you wait</a></p></form></div></div>`);
  scrollTo(0, 0);
  $('#code').focus();
}
async function mail(email) { address = email; await sendCode(email); askCode(); }

export default {
  title: 'Make your player profile',
  async render(el) {
    const { go } = await import('../main.js');
    root = el;
    await loadMe();
    const me = state.me?.profile;
    if (me && !state.me.anonymous) return go('/me', { replace: true });
    if (!me && state.me && !state.me.anonymous) return finishNew(el);
    look = me?.avatar ?? randomCharacter();
    banner = me?.banner ?? 'forest';
    const points = state.me?.stats?.points ?? 0;
    render(el, html`<div class="narrow page stack-l"><div><span class="new-tag">New way to log in</span><h1 style="margin-top:12px">Make your player profile</h1><p class="lead">Save your stats on every device, add a picture and banner, and add friends to see their stats. Free, takes 10 seconds.</p>${me && points ? html`<p>Your ${points} points come with you.</p>` : ''}</div>
      <div class="hem"><form class="inner stack-l" data-submit="register" novalidate>
        <div class="field"><label for="username">Username</label><input class="input" id="username" name="username" autocapitalize="off" autocomplete="nickname" spellcheck="false" maxlength="20" placeholder="MathKing254" value="${me?.username ?? ''}"><p class="help">3 to 20 letters or numbers. Everyone can see it.</p></div>
        ${me ? '' : html`<div class="field"><label for="county">Your county</label>${comboBox(prefs.county)}</div>`}
        <div class="field"><p class="label" id="look-label">Your picture</p><div class="join-look"><div class="stage3d small ${bannerOf(banner)}" id="my-look">${figure(look, 130)}</div><div class="stack" style="min-width:0"><div class="faces-row" role="radiogroup" aria-labelledby="look-label">${people.map(([name, c]) => html`<button type="button" role="radio" aria-checked="${c === look}" aria-label="${name}" data-act="character" data-id="${c}">${avatar(c, 64)}</button>`)}</div><div><button type="button" class="btn" data-act="dress">Dress them up</button></div></div></div></div>
        <div class="field"><p class="label" id="banner-label">Your banner</p>${bannerPicker(banner)}</div>
        <div class="field"><label for="reg-email">Email</label><input class="input" id="reg-email" name="email" type="email" autocomplete="email" placeholder="you@example.com"><p class="help">We send a code to log you in. No password. Nobody else sees your email.</p></div>
        <button class="btn primary big">Make my profile</button>
        <p class="help">By continuing you agree to the <a class="text-link" href="/terms">terms</a> and <a class="text-link" href="/privacy">privacy policy</a>.</p>
      </form></div>
      <div class="patch stack"><h2>Already have a profile?</h2><p class="muted">Type your email and we will send you a code to log in.</p><form class="row" data-submit="login" novalidate><label class="sr" for="email">Email</label><input class="input" style="flex:1 1 220px" id="email" name="email" type="email" autocomplete="email" placeholder="Your email"><button class="btn">Send code</button></form></div>
      ${me ? '' : html`<p style="text-align:center"><a class="text-link" href="/">Skip this and play now</a></p>`}</div>`);
    if (!me) wireCombo(el, prefs.county, (id) => { prefs.county = id; });
    return undefined;
  },
  actions: {
    character(b) { look = b.dataset.id; pick(); },
    banner(b) { banner = b.dataset.id; $('#my-look').className = `stage3d small ${bannerOf(banner)}`; $$('.banners button').forEach((x) => x.setAttribute('aria-checked', x === b)); },
    async dress() { const { dressDialog } = await import('../lib/dresser.js'), made = await dressDialog(look); if (made) { look = made; pick(); } },
    async register(form) {
      const username = form.username.value.trim(), email = form.email.value.trim(), me = state.me?.profile;
      if (!/^[A-Za-z0-9._-]{3,20}$/.test(username)) { form.username.focus(); return toast('Choose a username of 3 to 20 letters or numbers.'); }
      if (!me && !prefs.county) { $('#county').focus(); return toast('Choose your county.'); }
      if (!goodEmail(email)) { form.email.focus(); return toast('Type your email address.'); }
      if (me) { await api('me', { method: 'PATCH', body: { username, avatar: look, banner } }); await loadMe(true); } else if (!(await createPlayer({ username, avatar: look, banner }))) return undefined;
      await api('me/claim', { method: 'POST', body: { email } });
      return mail(email);
    },
    async login(form) { const email = form.email.value.trim(); if (!goodEmail(email)) { form.email.focus(); return toast('Type your email address.'); } return mail(email); },
    async again() { await sendCode(address); toast('Sent. The newest code is the one that works.'); },
    async code(form) {
      const code = form.code.value.replace(/\D/g, '');
      if (code.length < 6) { form.code.focus(); return toast('Type the whole code from the email.'); }
      await useCode(address, code);
      await loadMe(true);
      reconnect();
      const { go } = await import('../main.js'), p = state.me?.profile;
      if (!p) { toast('You are logged in. Now choose your name and county.'); return finishNew(); }
      toast(`Welcome, ${p.username}. Your stats are saved.`);
      return go('/me', { replace: true });
    },
    // Logged in with an email that has no profile yet.
    async finish(form) {
      const username = form.username.value.trim();
      if (!/^[A-Za-z0-9._-]{3,20}$/.test(username)) { form.username.focus(); return toast('Choose a username of 3 to 20 letters or numbers.'); }
      if (!prefs.county) { $('#county').focus(); return toast('Choose your county.'); }
      if (!(await createPlayer({ username, avatar: look, banner }))) return undefined;
      return (await import('../main.js')).go('/me', { replace: true });
    },
  },
};
export function finishNew(el = root) {
  root = el;
  look ??= randomCharacter(); banner ??= 'forest';
  render(root, html`<div class="narrow page stack-l"><div><h1>Almost done</h1><p class="lead">Pick a name and your county. You can change your picture and banner later.</p></div><div class="hem"><form class="inner stack-l" data-submit="finish" novalidate><div class="field"><label for="username">Username</label><input class="input" id="username" name="username" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="MathKing254"></div><div class="field"><label for="county">Your county</label>${comboBox(prefs.county)}</div><button class="btn primary big">Save my profile</button></form></div></div>`);
  wireCombo(root, prefs.county, (id) => { prefs.county = id; });
}
