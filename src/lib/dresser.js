// Pick a character, then change any piece: skin, hair, clothes, beads and more. The preview is stacked in the browser, so it is instant.
import { html, render, $, $$, dialog } from './dom.js';
import { ITEMS, SLOTS, SLOT_NAMES, CHARACTERS, encode, decode, isLong, layers, randomLook } from '../../shared/wardrobe.js';
import { figure } from './art.js';

// Swaps the whole outfit at once, when every piece has loaded, so nobody is seen half dressed.
let latest = 0;
async function dress(el, code) {
  const mine = ++latest;
  const pieces = await Promise.all(layers(code).map(async (x) => { const i = Object.assign(new Image(600, 900), { src: `/wear/${x}.webp`, alt: '' }); await i.decode().catch(() => {}); return i; }));
  if (mine === latest || !el.querySelector('[width="600"]')) el.replaceChildren(...pieces);
}
const TABS = [['who', 'Character'], ...SLOTS.map((s) => [s, SLOT_NAMES[s]])];

export const dresserHtml = html`<div class="dresser"><div class="stage3d"><div class="stack3d" data-stack></div><button type="button" class="btn small" data-random>Surprise me</button></div>
  <div class="closet"><div class="tabs" role="group" aria-label="What to change" data-tabs></div><div class="closet-items" data-items></div></div></div>`;

export function wireDresser(root, start, onChange = () => {}) {
  let code = start, tab = 'who';
  const stackEl = $('[data-stack]', root), items = $('[data-items]', root), tabs = $('[data-tabs]', root);
  const piece = (id, label, on, src) => html`<button type="button" class="piece" data-id="${id}" aria-pressed="${on}">${src ? html`<img src="${src}" alt="" width="96" height="96" loading="lazy">` : html`<span class="nothing"></span>`}<span>${label}</span></button>`;
  const list = () => {
    const look = decode(code);
    if (tab === 'who') return html`${[['him', 'Him'], ['her', 'Her']].map(([k, t]) => html`<h3>${t}</h3><div class="pieces people">${CHARACTERS[k].map(([label, c]) => html`<button type="button" class="piece" data-look="${c}" aria-pressed="${c === code}">${figure(c, 84)}<span>${label}</span></button>`)}</div>`)}`;
    const note = tab === 'bottom' && isLong(look) ? html`<p class="help">This outfit is long, so it covers trousers and skirts. Pick a shirt or tee under Top to show them.</p>` : '';
    return html`${note}<div class="pieces">${ITEMS[tab].map(([id, label]) => piece(id, label, look[tab] === id, ['none', 'bald', 'barefoot'].includes(id) ? null : `/wear/thumb/${tab}/${id}.webp`))}</div>`;
  };
  const paint = (all) => {
    dress(stackEl, code);
    if (all) { render(items, list()); return; }
    const look = decode(code);
    $$('.piece', items).forEach((b) => b.setAttribute('aria-pressed', b.dataset.look ? b.dataset.look === code : look[tab] === b.dataset.id));
  };
  const drawTabs = () => render(tabs, html`${TABS.map(([id, t]) => html`<button type="button" data-tab="${id}" aria-pressed="${id === tab}">${t}</button>`)}`);
  render(stackEl, figure(code, 200, 'waiting'));
  drawTabs(); paint(true);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; $$('[data-tab]', tabs).forEach((x) => x.setAttribute('aria-pressed', x === b)); render(items, list()); items.scrollTop = 0; b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); return; }
    if ('random' in b.dataset) code = randomLook();
    else if (b.dataset.look) code = b.dataset.look;
    else if (b.dataset.id) code = encode({ ...decode(code), [tab]: b.dataset.id });
    else return;
    paint('random' in b.dataset && tab === 'bottom');
    onChange(code);
  });
}
// The same editor in a pop-up. Gives back the new look, or null if closed.
export async function dressDialog(start) {
  let code = start;
  const closed = dialog(html`<form class="stack"><div class="row between"><h2 style="margin:0">Dress your character</h2><button type="button" class="text-link" data-close>Cancel</button></div>${dresserHtml}<button class="btn primary big" value="ok">Use this look</button></form>`);
  const box = $$('dialog').at(-1);
  box.classList.add('wide-dialog');
  wireDresser(box, start, (c) => { code = c; });
  return (await closed) ? code : null;
}
