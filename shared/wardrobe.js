// A character's look is a 12-letter code: one letter for each slot below, giving a position in its list.
import { ITEMS, LONG, COVERS, HIDES } from './wardrobe-items.js';
export { ITEMS };
export const SLOTS = Object.keys(ITEMS);
export const SLOT_NAMES = { skin: 'Skin', face: 'Face', hair: 'Hair', beard: 'Beard', top: 'Top', bottom: 'Bottom', shoes: 'Shoes', wrap: 'Over it', neck: 'Neck', eyes: 'Glasses', head: 'Headwear', prop: 'Holding' };
const BACKS = new Set(['hair/moran', 'hair/braids', 'hair/longlocs', 'hair/locs', 'wrap/backpack']);
const BIG = new Set(['afro', 'bigafro', 'honey', 'hightop', 'puffs', 'bun', 'knots']); // tucked in under a hat

const EMPTY = new Set(['none', 'bald', 'barefoot']);
export const encode = (look) => SLOTS.map((s) => Math.max(0, ITEMS[s].findIndex(([id]) => id === look[s])).toString(36)).join('');
export const validLook = (code) => typeof code === 'string' && /^[0-9a-z]{12}$/.test(code) && SLOTS.every((s, i) => parseInt(code[i], 36) < ITEMS[s].length);
export const decode = (code) => Object.fromEntries(SLOTS.map((s, i) => [s, ITEMS[s][parseInt(code[i], 36)][0]]));
export const isLong = (look) => LONG.includes(look.top);

// The pictures to stack, from back to front.
export function layers(code) {
  const l = decode(code), hat = COVERS.includes(l.head);
  if (HIDES.includes(l.head)) l.hair = 'bald';
  else if (hat && BIG.has(l.hair)) l.hair = 'fade';
  if (isLong(l)) l.bottom = 'none';
  const at = (s) => `${s}/${l[s]}`, back = ['wrap', 'hair'].map(at).filter((x) => BACKS.has(x)).map((x) => `${x}-back`);
  return [...back, ...['skin', 'face', 'beard', 'bottom', 'shoes', 'top', 'neck', 'wrap', 'hair', 'eyes', 'head', 'prop'].filter((s) => !EMPTY.has(l[s])).map(at)];
}

const look = (skin, face, hair, top, more = {}) => encode({ skin: String(skin), face, hair, beard: 'none', top, bottom: 'jeans', shoes: 'akala', wrap: 'none', neck: 'none', eyes: 'none', head: 'none', prop: 'none', ...more });
// Ready-dressed characters to start from.
export const CHARACTERS = {
  him: [
    ['Moran', look(1, 'smile', 'moran', 'shuka', { neck: 'collar', prop: 'warrior' })],
    ['Feathered moran', look(0, 'grin', 'bald', 'shuka-blue', { neck: 'collar', head: 'feathers', prop: 'warrior' })],
    ['Coast gentleman', look(3, 'grin', 'fade', 'kanzu', { head: 'kofia', beard: 'full' })],
    ['Kitenge style', look(2, 'grin', 'hightop', 'kitenge-shirt', { bottom: 'black', shoes: 'sneakers', eyes: 'round' })],
    ['Nairobi street', look(0, 'cool', 'locs', 'hoodie', { bottom: 'joggers', shoes: 'sneakers', eyes: 'shades', neck: 'headphones' })],
    ['Kitenge bomber', look(1, 'grin', 'fade', 'bomber', { bottom: 'cargo-black', shoes: 'chunky', neck: 'chain', head: 'bucket' })],
    ['Campus varsity', look(2, 'laugh', 'hightop', 'varsity', { bottom: 'wide', shoes: 'chunky', wrap: 'bag' })],
    ['Mzee', look(2, 'smile', 'grey', 'kaunda-grey', { bottom: 'black', beard: 'grey', shoes: 'smart', eyes: 'square', prop: 'book' })],
    ['Striker', look(1, 'laugh', 'fade', 'jersey', { bottom: 'shorts', shoes: 'red-sneakers', prop: 'football' })],
    ['Fisher', look(1, 'grin', 'fade', 'tee-white', { bottom: 'kikoi', head: 'straw', beard: 'goatee' })],
    ['Marathoner', look(0, 'grin', 'bald', 'singlet', { bottom: 'shorts', shoes: 'sneakers', neck: 'medal' })],
  ],
  her: [
    ['Bead queen', look(1, 'lashes', 'fade', 'hide', { neck: 'collar', head: 'beads' })],
    ['Warrior queen', look(1, 'lashes', 'moran', 'shuka', { neck: 'collar', head: 'beads', prop: 'warrior' })],
    ['Leso lady', look(2, 'lipstick', 'cornrows', 'leso', { head: 'headwrap', neck: 'cowries', prop: 'kiondo' })],
    ['Kitenge gown', look(3, 'laughlash', 'bigafro', 'kitenge-dress', { shoes: 'smart', neck: 'strands' })],
    ['Swahili style', look(4, 'lashes', 'bald', 'buibui', { head: 'hijab-green', shoes: 'smart' })],
    ['Nairobi street', look(2, 'lipstick', 'braids', 'shuka-jacket', { bottom: 'black', shoes: 'sneakers', eyes: 'lime-shades' })],
    ['Denim day', look(1, 'laughlash', 'longlocs', 'denim', { bottom: 'mini', shoes: 'chunky', head: 'beret' })],
    ['Crop and cargos', look(3, 'wink', 'bun', 'crop', { bottom: 'cargo', shoes: 'slides', neck: 'chain', eyes: 'lime-shades' })],
    ['Shuka chic', look(0, 'lashes', 'knots', 'tee-black', { bottom: 'kitenge-skirt', wrap: 'shuka', neck: 'strands' })],
    ['Graduate', look(3, 'laughlash', 'braids', 'kaunda', { bottom: 'black', head: 'mortarboard', shoes: 'smart', prop: 'book' })],
    ['Creator', look(4, 'wink', 'puffs', 'tee-lime', { bottom: 'jeans', shoes: 'black-sneakers', prop: 'camera' })],
  ],
};
export const DEFAULT_LOOK = CHARACTERS.him[3][1];
const pick = (list, r) => list[Math.floor(r() * list.length)];
export const randomCharacter = (r = Math.random) => pick([...CHARACTERS.him, ...CHARACTERS.her], r)[1];
export function randomLook(r = Math.random) {
  const l = decode(randomCharacter(r)), any = (s) => pick(ITEMS[s], r)[0], maybe = (s, p) => (r() < p ? any(s) : 'none');
  const face = any('face'), soft = /lash|lip/.test(face);
  return encode({ ...l, skin: any('skin'), face, hair: any('hair'), beard: soft ? 'none' : maybe('beard', 0.5), top: any('top'), bottom: any('bottom'), shoes: any('shoes'), wrap: maybe('wrap', 0.3), neck: maybe('neck', 0.6), eyes: maybe('eyes', 0.4), head: maybe('head', 0.6), prop: maybe('prop', 0.6) });
}
