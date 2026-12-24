import { html, render, $, toast } from '../lib/dom.js';
import { api, cfg, startSession, emailSignIn } from '../lib/net.js';
import { signIn } from '../lib/live.js';
import { state, prefs, loadMe } from '../lib/state.js';
import { avatar, ANIMALS } from '../lib/art.js';
import { comboBox, wireCombo } from '../lib/combo.js';
import { parseSocialUrl, usernameFrom, PLATFORM_NAMES } from '../../shared/social.js';

const animals = Object.keys(ANIMALS);
let animal, county, next, human = null, widget = null;

function loadTurnstile() {
  if (!cfg.turnstile) return;
  const draw = () => { if ($('#human')) widget = window.turnstile.render('#human', { sitekey: cfg.turnstile, theme: document.documentElement.dataset.theme, callback: (t) => { human = t; }, 'expired-callback': () => { human = null; } }); };
  if (window.turnstile) return draw();
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onload = draw;
  document.head.append(s);
}

export default {
  title: 'Create your profile',
  async render(el, _, q) {
    const { go } = await import('../main.js');
    await loadMe();
    next = q.get('next') ?? '';
    if (state.me?.profile) return go('/me', { replace: true });
    county = prefs.county;
    human = null;
    animal = animals[Math.floor(Math.random() * animals.length)];
    render(el, html`<div class="narrow page stack-l"><div><h1>Create your profile</h1><p class="muted">Paste a link to your own social profile. We take your username from it. No password needed.</p></div>
      <div class="hem"><form class="inner stack-l" data-submit="create" novalidate>
        <div class="field"><label for="url">Your profile link</label><input class="input" id="url" name="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://x.com/MathKing254" aria-describedby="url-help"><p class="help" id="url-help">X, Facebook, Instagram, TikTok or LinkedIn. Only you can see the link unless you choose to show it.</p></div>
        <div class="field"><label for="county">Your county</label>${comboBox(county)}</div>
        <div class="field"><p class="label" id="animal-label">Your animal</p><div class="faces-row" role="radiogroup" aria-labelledby="animal-label">${[animal, ...animals.filter((a) => a !== animal)].map((a) => html`<button type="button" role="radio" aria-checked="${a === animal}" aria-label="${ANIMALS[a]}" data-act="animal" data-id="${a}">${avatar(a, 64)}</button>`)}</div><p class="help">Kenyan wildlife. You can change it whenever you like.</p></div>
        <div id="human"></div>
        <button class="btn primary big">Create profile</button>
        <p class="help">Your profile will say "Unverified" until we have checked that the account is yours. By joining you agree to the <a class="text-link" href="/terms">terms</a> and <a class="text-link" href="/privacy">privacy policy</a>.</p>
      </form></div>
      <div class="patch stack"><h2>Played before?</h2><p class="muted">If you linked an email to your profile, we can send you a sign-in link. Pasting a social link never opens an existing profile.</p><form class="row" data-submit="recover"><label class="sr" for="email">Email</label><input class="input" style="flex:1 1 220px" id="email" name="email" type="email" autocomplete="email" required placeholder="Your email"><button class="btn">Send link</button></form></div></div>`);
    wireCombo(el, county, (id) => { county = prefs.county = id; });
    $('#url').addEventListener('input', (e) => {
      const help = $('#url-help');
      if (!e.target.value.trim()) return;
      try { const s = parseSocialUrl(e.target.value); render(help, html`You will play as <b>${usernameFrom(s)}</b>, from ${PLATFORM_NAMES[s.platform]}.`); } catch { help.textContent = 'X, Facebook, Instagram, TikTok or LinkedIn. Paste the full link to your profile.'; }
    });
    loadTurnstile();
  },
  leave() { if (widget != null) window.turnstile?.remove(widget); widget = null; },
  actions: {
    animal(b) { animal = b.dataset.id; b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', x === b)); },
    async create(form) {
      const help = $('#url-help');
      try { parseSocialUrl(form.url.value); help.classList.remove('error'); } catch (e) { help.classList.add('error'); help.textContent = e.message; form.url.focus(); return; }
      if (!county) { $('#county').focus(); toast('Choose your county.'); return; }
      if (cfg.turnstile && !human) { toast('Finish the human check first.'); return; }
      await startSession();
      let made;
      try { made = await api('profile', { method: 'POST', body: { url: form.url.value, countyId: county, avatar: animal, turnstile: human } }); } catch (e) { window.turnstile?.reset(widget); human = null; throw e; }
      await loadMe(true);
      signIn();
      toast(made.changedName ? `That name was taken, so you are ${made.username}.` : `Welcome, ${made.username}.`);
      const { go } = await import('../main.js');
      if (next === 'play') return go(`/play?category=${prefs.category}&level=${prefs.difficulty}`, { replace: true });
      if (/^c-[\w-]+$/.test(next)) return go(`/c/${next.slice(2)}`, { replace: true });
      if (next === 'friend') {
        const { code } = await api('challenge', { method: 'POST', body: { category: prefs.category, difficulty: prefs.difficulty } });
        return go(`/c/${code}`, { replace: true });
      }
      return go('/me', { replace: true });
    },
    async recover(form) { await emailSignIn(form.email.value.trim()); toast('Check your email for a sign-in link.'); form.reset(); },
  },
};
