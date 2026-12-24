import { html, render, $, $$, dialog, toast, store } from './dom.js';
import { cfg, api, save } from './net.js';

export const HASHTAG = '#SmartyCounty';
export const resultUrl = (slug) => `${cfg.url}/r/${slug}`;
const open = (url) => window.open(url, '_blank', 'noopener');
export const shareX = (text, url) => open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`);
export const shareWhatsApp = (text, url) => open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`);
export async function copy(text, message = 'Link copied.') {
  try { await navigator.clipboard.writeText(text); toast(message); } catch { await dialog(html`<h2>Copy this link</h2><input class="input" readonly value="${text}"><div class="row"><button class="btn" data-close>Done</button></div>`); }
}

const BACKS = [['green', 'Forest'], ['gold', 'Gold'], ['lime', 'Night'], ['purple', 'Purple']], SHAPES = [['square', 'Square', 'Any app'], ['x', 'Wide', 'X'], ['story', 'Tall', 'Status, stories']];

// Pick a background and shape, see the card, then save or share the JPG.
export async function cardDialog(card) {
  let made, back = store.get('cardBack') ?? 'green', shape = 'square', blob, turn = 0;
  if (!BACKS.some(([k]) => k === back)) back = 'green';
  const kit = import('../cards/card.js'), files = !!navigator.canShare?.({ files: [new File([new Blob(['x'])], 'a.jpg', { type: 'image/jpeg' })] });
  const closed = dialog(html`<div class="stack"><h2>Your card</h2><div class="card-view" id="card-view"><p class="muted">Making your card</p></div>
    <div class="backs" role="group" aria-label="Background">${BACKS.map(([k, t]) => html`<button type="button" data-back="${k}" aria-pressed="${k === back}" aria-label="${t}"><img src="/cards/${k}-small.jpg" alt="" width="47" height="84"><span>${t}</span></button>`)}</div>
    <div class="toggle" role="group" aria-label="Shape">${SHAPES.map(([k, t, s]) => html`<button type="button" data-shape="${k}" aria-pressed="${k === shape}">${t}<small>${s}</small></button>`)}</div>
    <div class="row" style="margin-top:4px"><button type="button" class="btn primary" data-save disabled>Download JPG</button>${files ? html`<button type="button" class="btn" data-send disabled>Share image</button>` : ''}<button type="button" class="btn" data-close>Close</button></div></div>`);
  const box = $$('dialog').at(-1), view = $('#card-view', box), buttons = $$('[data-save],[data-send]', box);
  const name = () => `smartycounty-${made.kind}-${shape}.jpg`;
  const draw = async () => {
    const mine = ++turn;
    buttons.forEach((b) => { b.disabled = true; });
    try {
      made ??= typeof card === 'function' ? await card() : card;
      const b = await (await kit).drawCard(made, shape, back);
      if (mine !== turn || !box.isConnected) return;
      blob = b;
      const old = $('img', view)?.src;
      render(view, html`<img src="${URL.createObjectURL(b)}" alt="Preview of your card">`);
      if (old) URL.revokeObjectURL(old);
      buttons.forEach((x) => { x.disabled = false; });
    } catch (e) { if (mine === turn) render(view, html`<p class="error">${e.message || 'The card could not be made. Try again.'}</p>`); }
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.back) { back = b.dataset.back; store.set('cardBack', back); $$('[data-back]', box).forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); }
    if (b.dataset.shape) { shape = b.dataset.shape; $$('[data-shape]', box).forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); }
    if ('save' in b.dataset) { save(blob, name()); toast('Card downloaded.'); }
    if ('send' in b.dataset) navigator.share({ files: [new File([blob], name(), { type: 'image/jpeg' })] }).catch(() => {});
  });
  draw();
  await closed;
}
export const makeCard = (kind, category) => () => api('share', { method: 'POST', body: { kind, category } });
