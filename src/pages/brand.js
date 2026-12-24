// Logo files, colours and simple rules for anyone writing about or linking to County Battle. Files come from scripts/brand.js.
import { html, render } from '../lib/dom.js';
import { copy } from '../lib/share.js';

const file = (name, type) => `/brand/county-battle-${name}.${type}`;
const LOGOS = [
  ['logo', 'Main logo', 'For black and dark backgrounds', 'dark', 2000, 352],
  ['logo-light-background', 'Logo for light backgrounds', 'For white and pale backgrounds', 'light', 2000, 352],
  ['shield', 'Shield', 'For small spaces on dark backgrounds', 'dark', 1000, 1000],
  ['shield-light-background', 'Shield for light backgrounds', 'For small spaces on white', 'light', 1000, 1000],
  ['app-icon', 'App icon', 'For profile pictures and link buttons', 'dark', 1024, 1024],
  ['trophy', 'Trophy', 'An extra picture for posts and posters', 'dark', 352, 400],
];
const COLOURS = [
  ['Lime', '#8CFF00', 'Main buttons'], ['Logo green', '#A8F602', 'The logo and big headings'], ['Forest', '#01411B', 'The app icon and posters'],
  ['Night', '#080D14', 'Backgrounds'], ['Panel', '#111923', 'Boxes on dark pages'], ['White', '#FFFFFF', 'Text on dark colours'],
];
const DOWN = html`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4.500 20h15"/></svg>`;

export default {
  title: 'Brand and logo downloads',
  render(el) {
    render(el, html`<div class="wrap page brand">
      <h1>Our logo and colours</h1><p class="lead">Writing about us, linking to us or posting your result? Take what you need.</p>
      <p><a class="btn primary" href="/brand/county-battle-brand.zip" download>${DOWN}Download everything</a></p>
      <h2 class="sr">Logos</h2>
      <div class="logo-grid">${LOGOS.map(([id, name, use, back, w, h]) => html`<div><div class="logo-back ${back}"><img src="${file(id, id === 'trophy' ? 'png' : 'svg')}" alt="County Battle ${name.toLowerCase()}" width="${w}" height="${h}" loading="lazy"></div>
        <h3>${name}</h3><p class="muted">${use}</p><div class="row"><a class="btn small" href="${file(id, 'png')}" download aria-label="${name}, PNG">${DOWN}PNG</a>${id === 'trophy' ? '' : html`<a class="btn small line" href="${file(id, 'svg')}" download aria-label="${name}, SVG">${DOWN}SVG</a>`}</div></div>`)}</div>
      <p class="muted">Use PNG for documents, posts and messages. SVG stays sharp at any size, so use it for print and websites.</p>
      <h2>Colours</h2><p class="muted">Tap a colour to copy its code.</p>
      <div class="swatches">${COLOURS.map(([name, hex, use]) => html`<button type="button" class="swatch" data-act="copyColour" data-hex="${hex}" data-name="${name}"><i style="background:${hex}"></i><b>${name}</b><span class="num">${hex}</span><small>${use}</small></button>`)}</div>
      <p class="muted">On white, use Leaf (#4E9400) in place of lime, and Ink (#0C141D) for text. Lime is too bright to read on white.</p>
      <div class="brand-two">
        <section class="patch"><h2>Name and font</h2><p>Write our name as <b>County Battle</b>, two words with a capital C and a capital B. Our line is <b>47 Counties. One Champion.</b></p><p>The website uses <b>Inter</b>. Cards, posters and videos use <b>Barlow</b> Black Italic. Both are free from Google Fonts.</p><p class="type-show" aria-hidden="true">47 Counties</p></section>
        <section class="patch"><h2>Please</h2><ul class="ticks"><li>Leave clear space around the logo, about half the height of the shield.</li><li>Keep the main logo at least 120 pixels or 30 mm wide. If you have less room, use the shield.</li><li>Link to www.countybattle.co.ke when you can.</li></ul>
          <h2>Please do not</h2><ul class="ticks no"><li>Stretch, recolour or redraw the logo.</li><li>Use it as your own logo, or in a way that suggests we run or back your business.</li></ul></section>
      </div>
      <p>Need something else? Write to <a class="text-link" href="mailto:notifications@countybattle.co.ke">notifications@countybattle.co.ke</a>.</p></div>`);
  },
  actions: { copyColour: (b) => copy(b.dataset.hex, `${b.dataset.name} copied: ${b.dataset.hex}`) },
};
