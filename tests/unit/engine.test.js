import { describe, it, expect } from 'vitest';
import { ENGINE, WARM, fresh } from '../../server/questions/engine.js';
import { CATEGORIES } from '../../shared/game.js';

describe('the question engine', () => {
  it('has makers for every category', () => expect(Object.keys(ENGINE).sort()).toEqual(CATEGORIES.map((c) => c.id).sort()));
  for (const [category, makers] of [...Object.entries(ENGINE), ...Object.entries(WARM)]) {
    it(`${category}: every maker gives four different answers with one right`, () => {
      for (const make of makers) for (let i = 0; i < 120; i++) {
        const q = make();
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
        expect(q.options[q.correctIndex]).toBeTruthy();
        expect(`${q.text} ${q.explanation} ${q.options.join(' ')}`).not.toMatch(/undefined|NaN|null|\[object/);
        expect(q.text.length).toBeLessThan(200);
        expect(q.fingerprint).toMatch(/^[0-9a-f]{32}$/);
      }
    });
  }
  it('never gives a fact from the last matches while others are left', () => {
    for (const category of Object.keys(ENGINE)) {
      const seen = new Set();
      for (let i = 0; i < 40; i++) { const q = fresh(category, seen); expect(seen.has(q.fingerprint)).toBe(false); seen.add(q.fingerprint); }
    }
  });
});
