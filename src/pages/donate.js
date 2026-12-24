import { html, render, $, $$, n, toast } from '../lib/dom.js';
import { api, cfg } from '../lib/net.js';
import { state, loadMe } from '../lib/state.js';
import { play } from '../lib/sound.js';
import { figure, art } from '../lib/art.js';
import { CHARACTERS } from '../../shared/wardrobe.js';
import { DONATION } from '../../shared/social.js';

let amount, el;
async function thank(reference) {
  history.replaceState(null, '', '/donate');
  render(el, html`<div class="narrow stage center"><p class="muted" role="status">Checking your donation</p></div>`);
  for (let i = 0; i < 8 && $('.stage', el); i++) {
    const r = await api('donate/confirm', { method: 'POST', body: { reference }, auth: false });
    if (r.status === 'paid') { play('award'); return render(el, html`<div class="narrow stage center"><div>${art('trophy/overall-champion', '', 210, 'mid')}</div><h1>Asante sana!</h1><p class="lead">Your donation of Ksh ${n(r.amount)} has arrived. You are helping keep County Battle free for all 47 counties.</p><div><a class="btn primary big" href="/">Play a match</a></div></div>`); }
    if (r.status === 'failed') break;
    await new Promise((ok) => setTimeout(ok, 3000));
  }
  return render(el, html`<div class="narrow stage center"><h1>We have not received it yet</h1><p class="muted">If you paid, it can take a few minutes, and a receipt will come to your email. If you cancelled, nothing was charged.</p><div><a class="btn primary" href="/donate">Back to donate</a></div></div>`);
}

export default {
  title: 'Donate',
  async render(root, _, q) {
    el = root;
    const reference = q.get('reference') ?? q.get('trxref');
    if (reference) return thank(reference);
    amount = 200;
    await loadMe().catch(() => {});
    return render(el, html`<div class="narrow page stack-l"><div class="donate-top"><div><h1>Support County Battle</h1><p class="muted" style="margin-top:8px">The game is free. Donations pay for the servers and for new questions. Any amount helps.</p></div>${figure(CHARACTERS.him[0][1], 120)}</div>
      ${cfg.pay ? html`<div class="hem"><form class="inner stack-l" data-submit="donate" novalidate>
        <div class="field"><p class="label" id="amount-label">Choose an amount</p><div class="amounts" role="radiogroup" aria-labelledby="amount-label">${DONATION.choices.map((x) => html`<button type="button" class="amount" role="radio" aria-checked="${x === amount}" data-act="amount" data-id="${x}"><small>Ksh</small>${n(x)}</button>`)}</div></div>
        <div class="field"><label for="other">Or type your own (Ksh)</label><input class="input" id="other" name="other" type="number" inputmode="numeric" min="${DONATION.min}" max="${DONATION.max}" step="1" placeholder="Another amount"></div>
        <div class="field"><label for="donor">Email for your receipt</label><input class="input" id="donor" name="email" type="email" autocomplete="email" required placeholder="you@example.com" value="${state.me?.email ?? ''}"></div>
        <button class="btn primary big" id="give">Donate Ksh ${n(amount)}</button>
        <p class="help">You pay on Paystack's secure page with M-Pesa, Airtel Money or card. A donation does not buy points, trophies or an advantage, and County Battle is not a registered charity.</p></form></div>` : html`<p class="patch">Donations are not open yet. Please check again soon.</p>`}</div>`);
  },
  actions: {
    amount(b) { amount = Number(b.dataset.id); $('#other').value = ''; $$('.amount').forEach((x) => x.setAttribute('aria-checked', x === b)); label(); },
    async donate(form) {
      if (!Number.isInteger(amount) || amount < DONATION.min || amount > DONATION.max) { $('#other').focus(); return toast(`Choose a whole amount from Ksh ${DONATION.min} to Ksh ${n(DONATION.max)}.`); }
      if (!/^\S+@\S+\.\S+$/.test(form.email.value.trim())) { form.email.focus(); return toast('Type your email address for the receipt.'); }
      const { url } = await api('donate', { method: 'POST', body: { amount, email: form.email.value.trim() } });
      return location.assign(url);
    },
  },
};
const label = () => { $('#give').textContent = amount ? `Donate Ksh ${n(amount)}` : 'Donate'; };
function onOther(e) { if (e.target.id !== 'other') return; amount = Number(e.target.value) || 0; $$('.amount').forEach((x) => x.setAttribute('aria-checked', false)); label(); }
document.addEventListener('input', onOther); // ignored everywhere except on this page's own box
