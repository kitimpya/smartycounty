import { html } from './dom.js';
import { BANNERS } from '../../shared/banners.js';

export const bannerOf = (id) => `banner-${Object.hasOwn(BANNERS, id ?? '') ? id : 'forest'}`;
export const bannerPicker = (now) => html`<div class="banners" role="radiogroup" aria-label="Banner">${Object.entries(BANNERS).map(([id, name]) => html`<button type="button" role="radio" class="${bannerOf(id)}" aria-checked="${id === now}" data-act="banner" data-id="${id}"><span>${name}</span></button>`)}</div>`;
// The offer to register, shown to guests and visitors.
export const profileCard = (small) => html`<section class="patch profile-card ${small ? 'small' : ''}"><div><span class="new-tag">New way to log in</span><h2>Make your player profile</h2><p>Save your stats on every device, add a picture and banner, and add friends to see their stats.</p></div><div><a class="btn primary" href="/join">Make my profile</a><small>Free, takes 10 seconds</small></div></section>`;
