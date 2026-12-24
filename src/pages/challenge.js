import { html, render, $ } from '../lib/dom.js';
import { api, cfg } from '../lib/net.js';
import { live, listen, send } from '../lib/live.js';
import { state, loadMe } from '../lib/state.js';
import { ensurePlayer } from '../lib/guest.js';
import { copy, shareWhatsApp, shareX } from '../lib/share.js';
import { categoryById } from '../../shared/game.js';
import '../styles/play.css';

let off, code, info;
const url = () => `${cfg.url}/c/${code}`;
const message = () => `I challenge you to a ${categoryById(info.category).name} battle on County Battle. Can your county beat ${state.me.profile.county}?`;
const plainUrl = () => url().replace(/^https?:\/\//, '');
const level = (d) => (d === 'advanced' ? 'Advanced' : 'Standard');

export default {
  title: 'Friend challenge',
  async render(el, p) {
    code = p.code;
    [info] = await Promise.all([api(`challenge/${encodeURIComponent(code)}`), loadMe()]);
    const what = `${categoryById(info.category).name}, ${level(info.difficulty)}`;
    if (!info.open) return render(el, html`<div class="narrow stage center"><h1>This challenge has ended</h1><p class="muted">Challenges last 24 hours and can be played once.</p><div><a class="btn primary" href="/">Start a new one</a></div></div>`);
    // Opening the link is saying yes: a new visitor only picks a county, then goes straight in.
    if (!state.me?.profile) {
      render(el, html`<div class="narrow stage center"><p class="eyebrow">You have been challenged</p><h1>${info.from} from ${info.county} wants to play you</h1><p class="muted">${what}. Five questions. It is free, and you do not need an account.</p><div><button class="btn primary big" data-act="accept">Play now</button></div></div>`);
      if (await ensurePlayer()) return (await import('../main.js')).go(`/c/${code}`, { replace: true });
      return undefined;
    }
    const mine = info.from === state.me.profile.username;
    render(el, html`<div class="narrow stage center"><div class="finding"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="var(--accent)" stroke-width="4" stroke-dasharray="13 10" stroke-linecap="round"/></svg></div>
      <h1>${mine ? 'Send this link to a friend' : `Waiting for ${info.from}`}</h1><p class="muted">${what}</p>
      ${mine ? html`<div class="stack"><div class="link-box"><output id="link">${plainUrl()}</output><button class="btn small" data-act="copy">Copy link</button></div>
        <button class="btn primary wide" data-act="wa">Send on WhatsApp</button><div class="pair">${navigator.share ? html`<button class="btn" data-act="more">More apps</button>` : ''}<button class="btn" data-act="x">Share on X</button></div></div>
      <ol class="steps muted"><li>Send the link to one friend.</li><li>Come back to County Battle. You can look around while you wait.</li><li>When your friend opens the link, a pop-up asks you to accept. Press it and the match starts.</li></ol>`
    : html`<p id="wait-note">We are asking ${info.from} to accept. The match starts as soon as they do, so keep this page open.</p>`}
      <p class="muted small-text">The link works for 24 hours and for one match. Friendly matches do not change points or leaderboards.</p><a class="text-link" href="/">Cancel</a></div>`);
    const enter = () => send({ t: 'room', code });
    off = listen((m) => {
      if (m.t === 'ready') enter();
      if (m.t === 'room' && m.hostOnline === false && $('#wait-note')) $('#wait-note').textContent = `${info.from} is not on County Battle right now. They get a pop-up the moment they come back, so keep this page open.`;
      if (m.t === 'error') render(el, html`<div class="narrow stage center"><h1>We could not start this match</h1><p class="muted">${m.message}</p><div><a class="btn primary" href="/">Go to the home page</a></div></div>`);
    });
    if (live.ready) enter();
  },
  leave() { off?.(); off = null; if (!location.pathname.startsWith('/play')) send({ t: 'leave_queue' }); },
  actions: { accept: async () => { if (await ensurePlayer()) await (await import('../main.js')).go(`/c/${code}`, { replace: true }); }, wa: () => shareWhatsApp(message(), url()), x: () => shareX(message(), url()), copy: () => copy(url()), more: () => navigator.share({ title: 'County Battle', text: message(), url: url() }).catch(() => {}), },
};
