import { html, render, ago } from '../lib/dom.js';
import { api } from '../lib/net.js';
import { facts } from '../cards/facts.js';
import { figure } from '../lib/art.js';
import { resultUrl, shareX, shareWhatsApp, cardDialog, copy } from '../lib/share.js';

let r;
const text = () => (r.kind === 'match' ? `${r.data.username} from ${r.data.county} ${{ win: 'won', draw: 'drew', loss: 'played' }[r.data.outcome]} on County Battle. Can your county do better? #CountyBattle` : `${r.data.username} is playing for ${r.data.county} on County Battle. Can you beat that? #CountyBattle`);

export default {
  title: 'Result',
  async render(el, { slug }) {
    r = await api(`result/${slug}`, { auth: false });
    const f = facts(r), d = r.data;
    render(el, html`<div class="narrow page stack-l"><div class="hem"><div class="inner stack" style="text-align:center">
      <p class="eyebrow" ${r.kind === 'match' && d.outcome === 'draw' ? html`style="color:var(--gold)"` : ''}>${f.title}</p>${figure(d.avatar, 150, 'mid')}<h1><a href="/u/${d.username}" style="text-decoration:none">${d.username}</a></h1><p class="muted">Playing for ${d.county}</p>
      <p class="num" style="font-size:clamp(3.4rem,17vw,6rem);font-weight:850;letter-spacing:-.06em;line-height:1">${f.big}</p><p class="muted">${f.under}</p>
      <dl class="sum" style="text-align:left">${f.rows.map(([k, v]) => html`<div><dt class="muted">${k}</dt><dd>${v}</dd></div>`)}</dl></div></div>
      ${r.voided ? html`<p class="error">A moderator voided this match, so it no longer counts.</p>` : html`<p class="muted" style="text-align:center">Confirmed by County Battle. Recorded on ${ago(r.at)}.</p>`}
      <a class="btn primary big" href="/">Play for your county</a>
      <div class="actions row"><button class="btn" data-act="wa">Share on WhatsApp</button><button class="btn" data-act="x">Share on X</button><button class="btn" data-act="card">Download card</button><button class="btn" data-act="copy">Copy link</button></div></div>`);
  },
  actions: { wa: () => shareWhatsApp(text(), resultUrl(r.slug)), x: () => shareX(text(), resultUrl(r.slug)), card: () => cardDialog(r), copy: () => copy(resultUrl(r.slug)) },
};
