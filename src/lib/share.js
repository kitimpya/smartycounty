import { html, dialog, toast } from './dom.js';
import { cfg, api } from './net.js';

export const HASHTAG = '#SmartyCounty';
export const resultUrl = (slug) => `${cfg.url}/r/${slug}`;
const open = (url) => window.open(url, '_blank', 'noopener');
export const shareX = (text, url) => open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`);
export const shareWhatsApp = (text, url) => open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`);
export async function copy(text, message = 'Link copied.') {
  try { await navigator.clipboard.writeText(text); toast(message); } catch { await dialog(html`<h2>Copy this link</h2><input class="input" readonly value="${text}"><div class="row"><button class="btn" data-close>Done</button></div>`); }
}

// Draws the picture only once a size has been chosen.
export async function cardDialog(card) {
  const size = await dialog(html`<form class="stack"><h2>Download card</h2><p class="muted">Where will you post it?</p>
    <button class="btn wide" value="square">Any app (square)</button><button class="btn wide" value="x">X (wide)</button><button class="btn wide" value="story">WhatsApp Status or stories (tall)</button>
    <button type="button" class="text-link" data-close>Cancel</button></form>`);
  if (!size?.button) return;
  try {
    const { drawCard } = await import('../cards/card.js');
    const { save } = await import('./net.js');
    const made = typeof card === 'function' ? await card() : card;
    save(await drawCard(made, size.button), `smartycounty-${made.kind}-${size.button}.png`);
    toast('Card downloaded.');
  } catch (e) { toast(e.message || 'The card could not be made. Try again.'); }
}
export const makeCard = (kind, category) => () => api('share', { method: 'POST', body: { kind, category } });
