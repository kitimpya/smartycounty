// Social links as "Follow me" icons, and the website link.
import { html } from './dom.js';
import { mark, GLOBE } from './icons.js';
import { PLATFORM_NAMES, siteName } from '../../shared/social.js';

export const followRow = (p) => (p.social.length || p.website ? html`<div class="follow">${p.social.length ? html`<span>Follow me</span>${p.social.map((s) => html`<a class="follow-btn ${s.platform}" href="${s.url}" target="_blank" rel="noopener nofollow ugc" aria-label="Follow ${p.username} on ${PLATFORM_NAMES[s.platform]}" title="${PLATFORM_NAMES[s.platform]}${s.verified ? ', checked by us' : ''}">${mark(s.platform)}${s.verified ? html`<i aria-hidden="true">✓</i>` : ''}</a>`)}` : ''}${p.website ? html`<a class="site-link" href="${p.website}" target="_blank" rel="noopener nofollow ugc sponsored">${GLOBE}${siteName(p.website)}</a>` : ''}</div>` : '');
