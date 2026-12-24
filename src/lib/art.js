import { html } from './dom.js';
import { ANIMALS, ROLES } from '../../shared/showcase.js';
import { categoryById } from '../../shared/game.js';

export const art = (path, alt = '', size = 64, cls = '') => html`<img class="art ${cls}" src="/art/${path}.svg" alt="${alt}" width="${size}" height="${size}" loading="lazy" decoding="async">`;
export const avatar = (key, size = 32, cls = '') => art(`animal/${key || 'lion'}`, '', size, `avatar ${cls}`);
export const roleBadge = (key, size = 110) => (ROLES[key] ? art(`role/${key}`, `${ROLES[key]} badge`, size) : '');
const MEDALS = { 'warming-up': 'Warming Up', 'on-fire': 'On Fire', 'brain-warrior': 'Brain Warrior', unstoppable: 'Unstoppable', 'county-genius': 'County Genius', 'county-legend': 'County Legend', 'national-legend': 'National Legend', immortal: 'Immortal', 'brain-goat': 'Brain GOAT' };
export function itemName(id) {
  const [kind, key] = id.split('/');
  if (kind === 'medal') return MEDALS[key] ?? 'Medal';
  const at = key.lastIndexOf('-'), scope = key.slice(0, at), tier = key.slice(at + 1);
  return `${scope === 'overall' ? 'All-round' : categoryById(scope).name} ${tier}`;
}
export { ANIMALS, ROLES };
