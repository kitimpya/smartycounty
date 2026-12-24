import { html, render, $, $$, toast } from '../lib/dom.js';
import { api, emailSignIn, linkEmail } from '../lib/net.js';
import { state, prefs, loadMe } from '../lib/state.js';
import { avatar, figure } from '../lib/art.js';
import { comboBox, wireCombo } from '../lib/combo.js';
import { createPlayer } from '../lib/guest.js';
import { CHARACTERS, randomCharacter } from '../../shared/wardrobe.js';

let look;
const pick = () => { render($('#my-look'), figure(look, 130)); $$('.faces-row button').forEach((x) => x.setAttribute('aria-checked', x.dataset.id === look)); };
const people = Array.from({ length: Math.max(CHARACTERS.him.length, CHARACTERS.her.length) }, (_, i) => [CHARACTERS.him[i], CHARACTERS.her[i]]).flat().filter(Boolean);

export default {
  title: 'Register',
  async render(el) {
    const { go } = await import('../main.js');
    await loadMe();
    const me = state.me?.profile;
    if (me && !state.me.anonymous) return go('/me', { replace: true });
    look = me?.avatar ?? randomCharacter();
    const points = state.me?.stats?.points ?? 0;
    render(el, html`<div class="narrow page stack-l"><div><h1>${me ? 'Register and keep your scores' : 'Create your account'}</h1><p class="muted">${me ? `You are playing as a guest${points ? ` with ${points} points` : ''}. Register to keep your name, points and trophies on any phone or computer.` : 'Your points, streaks and trophies are saved to your account. No password needed.'}</p></div>
      <div class="hem"><form class="inner stack-l" data-submit="register" novalidate>
        <div class="field"><label for="username">Username</label><input class="input" id="username" name="username" autocapitalize="off" autocomplete="nickname" spellcheck="false" maxlength="20" placeholder="MathKing254" value="${me?.username ?? ''}"><p class="help">3 to 20 letters or numbers. Everyone can see it.</p></div>
        ${me ? '' : html`<div class="field"><label for="county">Your county</label>${comboBox(prefs.county)}</div>`}
        <div class="field"><p class="label" id="look-label">Your character</p><div class="join-look"><div class="stage3d small" id="my-look">${figure(look, 130)}</div><div class="stack" style="min-width:0"><div class="faces-row" role="radiogroup" aria-labelledby="look-label">${people.map(([name, c]) => html`<button type="button" role="radio" aria-checked="${c === look}" aria-label="${name}" data-act="character" data-id="${c}">${avatar(c, 64)}</button>`)}</div><div><button type="button" class="btn" data-act="dress">Dress them up</button></div><p class="help">Shuka, kitenge, kanzu, streetwear, beads and more. You can change it whenever you like.</p></div></div></div>
        <div class="field"><label for="reg-email">Email</label><input class="input" id="reg-email" name="email" type="email" autocomplete="email" placeholder="you@example.com"><p class="help">We send one link to confirm it. Nobody else sees your email.</p></div>
        <button class="btn primary big">Register</button>
        <p class="help">By registering you agree to the <a class="text-link" href="/terms">terms</a> and <a class="text-link" href="/privacy">privacy policy</a>.</p>
      </form></div>
      <div class="patch stack"><h2>Already registered?</h2><p class="muted">We will email you a sign-in link.</p><form class="row" data-submit="recover"><label class="sr" for="email">Email</label><input class="input" style="flex:1 1 220px" id="email" name="email" type="email" autocomplete="email" required placeholder="Your email"><button class="btn">Send link</button></form></div>
      ${me ? '' : html`<p style="text-align:center"><a class="text-link" href="/">Skip this and play now</a></p>`}</div>`);
    if (!me) wireCombo(el, prefs.county, (id) => { prefs.county = id; });
    return undefined;
  },
  actions: {
    character(b) { look = b.dataset.id; pick(); },
    async dress() { const { dressDialog } = await import('../lib/dresser.js'), made = await dressDialog(look); if (made) { look = made; pick(); } },
    async register(form) {
      const username = form.username.value.trim(), email = form.email.value.trim(), me = state.me?.profile;
      if (!/^[A-Za-z0-9._-]{3,20}$/.test(username)) { form.username.focus(); return toast('Choose a username of 3 to 20 letters or numbers.'); }
      if (!me && !prefs.county) { $('#county').focus(); return toast('Choose your county.'); }
      if (!/^\S+@\S+\.\S+$/.test(email)) { form.email.focus(); return toast('Type your email address.'); }
      if (me) { await api('me', { method: 'PATCH', body: { username, avatar: look } }); await loadMe(true); } else if (!(await createPlayer({ username, avatar: look }))) return undefined;
      await linkEmail(email);
      render($('.hem .inner'), html`<div class="stack" style="text-align:center"><h2>Check your email</h2><p>We sent a link to <b>${email}</b>. Open it on this device to finish.</p><p class="muted">You can keep playing as ${username} in the meantime.</p><div><a class="btn primary big" href="/">Play now</a></div></div>`);
      return scrollTo(0, 0);
    },
    async recover(form) { await emailSignIn(form.email.value.trim()); toast('Check your email for a sign-in link.'); form.reset(); },
  },
};
