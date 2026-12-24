import { html } from './dom.js';
import { ROLES } from '../../shared/showcase.js';
import { DEFAULT_LOOK, validLook } from '../../shared/wardrobe.js';
import { categoryById } from '../../shared/game.js';
import { COUNTIES } from '../../shared/counties.js';

export const art = (path, alt = '', size = 64, cls = '') => html`<img class="art ${cls}" src="/art/${path}.webp" alt="${alt}" width="${size}" height="${size}" loading="lazy" decoding="async">`;
const lookOf = (code) => (validLook(code) ? code : DEFAULT_LOOK);
// The round face, and the whole character. The server puts the outfit together.
export const avatar = (code, size = 32, cls = '') => html`<img class="art avatar ${cls}" src="/avatar/${lookOf(code)}-face.webp" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`;
export const figure = (code, size = 200, cls = '') => html`<img class="art figure ${cls}" src="/avatar/${lookOf(code)}.webp" alt="" width="${size}" height="${size * 1.5}" loading="lazy" decoding="async">`;
export const roleBadge = (key, size = 110) => (ROLES[key] ? art(`role/${key}`, `${ROLES[key]} badge`, size) : '');
const MEDALS = { 'warming-up': 'Warming Up', 'on-fire': 'On Fire', 'brain-warrior': 'Brain Warrior', unstoppable: 'Unstoppable', 'county-genius': 'County Genius', 'county-legend': 'County Legend', 'national-legend': 'National Legend', immortal: 'Immortal', 'brain-goat': 'Brain GOAT' };
export function itemName(id) {
  const [kind, key] = id.split('/');
  if (kind === 'medal') return MEDALS[key] ?? 'Medal';
  const at = key.lastIndexOf('-'), scope = key.slice(0, at), tier = key.slice(at + 1);
  return `${scope === 'overall' ? 'All-round' : categoryById(scope).name} ${tier}`;
}
export { ROLES };

// The county's flag, from its name. On the website only: download cards stay free of flags.
const SLUGS = new Map(COUNTIES.map((c) => [c.name, c.slug]));
export const flag = (name, big) => (SLUGS.has(name) ? html`<img class="flag ${big ? 'big' : ''}" src="/flags/${SLUGS.get(name)}${big ? '' : '-small'}.webp" alt="${big ? `Flag of ${name} County` : ''}" width="${big ? 165 : 27}" height="${big ? 110 : 18}" loading="lazy" decoding="async">` : '');
