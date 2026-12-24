// Social links as "Follow me" icons, and the website link.
import { html, dialog } from './dom.js';
import { mark, GLOBE } from './icons.js';
import { PLATFORM_NAMES, siteName } from '../../shared/social.js';

export const followRow = (p) => (p.social.length || p.website ? html`<div class="follow">${p.social.length ? html`<span>Follow me</span>${p.social.map((s) => html`<a class="follow-btn ${s.platform}" href="${s.url}" target="_blank" rel="noopener nofollow ugc" aria-label="Follow ${p.username} on ${PLATFORM_NAMES[s.platform]}" title="${PLATFORM_NAMES[s.platform]}${s.verified ? ', checked by us' : ''}">${mark(s.platform)}${s.verified ? html`<i aria-hidden="true">✓</i>` : ''}</a>`)}` : ''}${p.website ? html`<a class="site-link" href="${p.website}" target="_blank" rel="noopener nofollow ugc sponsored">${GLOBE}${siteName(p.website)}</a>` : ''}</div>` : '');

// "Follow" always means the player's own social media. One page opens straight away; several show a short list.
export const followButton = (p) => (!p.social?.length ? '' : p.social.length === 1
  ? html`<a class="btn primary" href="${p.social[0].url}" target="_blank" rel="noopener nofollow ugc">${mark(p.social[0].platform)}Follow on ${PLATFORM_NAMES[p.social[0].platform]}</a>`
  : html`<button class="btn primary" data-act="followOn">Follow</button>`);
export const followDialog = (p) => dialog(html`<div class="stack"><h2>Follow ${p.username}</h2>${p.social.map((s) => html`<a class="btn wide" href="${s.url}" target="_blank" rel="noopener nofollow ugc">${mark(s.platform)}${PLATFORM_NAMES[s.platform]}</a>`)}<button type="button" class="text-link" data-close>Close</button></div>`);
