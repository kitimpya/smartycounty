import { describe, expect, it } from 'vitest';
import { CHARACTERS, DEFAULT_LOOK, ITEMS, SLOTS, decode, encode, layers, randomLook, validLook } from '../../shared/wardrobe.js';

describe('wardrobe', () => {
  it('turns looks into codes and back', () => {
    for (const [, code] of [...CHARACTERS.him, ...CHARACTERS.her]) { expect(validLook(code)).toBe(true); expect(encode(decode(code))).toBe(code); }
    for (let i = 0; i < 300; i++) { const c = randomLook(); expect(validLook(c)).toBe(true); expect(layers(c).length).toBeGreaterThan(2); }
  });
  it('refuses codes that are not real looks', () => {
    for (const bad of [null, undefined, 5, '', 'lion', 'zzzzzzzzzzzz', `${DEFAULT_LOOK}0`, '../../secret']) expect(validLook(bad)).toBe(false);
  });
  it('fits every list in one letter', () => { expect(SLOTS.length).toBe(12); for (const s of SLOTS) expect(ITEMS[s].length).toBeLessThanOrEqual(36); });
  it('hides what an outfit covers', () => {
    const l = decode(DEFAULT_LOOK);
    expect(layers(encode({ ...l, top: 'kanzu' })).some((x) => x.startsWith('bottom/'))).toBe(false);
    expect(layers(encode({ ...l, hair: 'bigafro', head: 'cap' }))).toContain('hair/fade');
    expect(layers(encode({ ...l, hair: 'braids', head: 'hijab' })).some((x) => x.startsWith('hair/'))).toBe(false);
    expect(layers(encode({ ...l, hair: 'braids' }))[0]).toBe('hair/braids-back');
  });
});
