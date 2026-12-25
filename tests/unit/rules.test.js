import { describe, it, expect } from 'vitest';
import { parseSocialUrl, parseWebsite, siteName, usernameFrom } from '../../shared/social.js';
import { COUNTIES } from '../../shared/counties.js';
import { CATEGORIES } from '../../shared/game.js';
import { MATH } from '../../server/questions/math.js';
import { makePuzzle, solve } from '../../server/questions/sudoku.js';
import { FACTS } from '../../server/questions/facts.js';
import { WORDS } from '../../server/questions/words.js';

const GENERATORS = { general: WORDS, ...FACTS };

describe('counties and categories', () => {
  it('has all 47 counties with their official codes', () => {
    expect(COUNTIES).toHaveLength(47);
    expect(new Set(COUNTIES.map((c) => c.slug)).size).toBe(47);
    expect(COUNTIES[0]).toMatchObject({ code: '001', name: 'Mombasa' });
    expect(COUNTIES[20]).toMatchObject({ code: '021', name: "Murang'a", slug: 'muranga' });
    expect(COUNTIES[46]).toMatchObject({ code: '047', name: 'Nairobi' });
  });
  it('has twelve categories', () => expect(CATEGORIES).toHaveLength(12));
});

describe('website links', () => {
  it.each([['www.Kiti.co.ke', 'https://www.kiti.co.ke'], ['http://shop.example.com/a?b=1', 'https://shop.example.com/a?b=1']])('accepts %s', (a, b) => expect(parseWebsite(a)).toBe(b));
  it.each(['', 'hello', 'javascript:alert(1)', 'data:text/html,x', 'https://localhost', 'https://10.0.0.1', 'https://me:pw@x.com', 'https://x.com:8080', 'https://<b>.com', 'ftp://x.com'])('refuses %s', (a) => expect(() => parseWebsite(a)).toThrow());
  it('names the site', () => expect(siteName('https://www.kiti.co.ke/x')).toBe('kiti.co.ke'));
});
describe('social links', () => {
  it.each([
    ['https://x.com/MathKing254', 'x', 'MathKing254'], ['twitter.com/MathKing254?s=21', 'x', 'MathKing254'], ['https://www.instagram.com/nyeri.quiz/', 'instagram', 'nyeri.quiz'],
    ['https://www.tiktok.com/@brain_254', 'tiktok', 'brain_254'], ['https://m.facebook.com/jane.wanjiku', 'facebook', 'jane.wanjiku'], ['https://ke.linkedin.com/in/jane-doe-123', 'linkedin', 'jane-doe-123'],
  ])('reads %s', (url, platform, handle) => expect(parseSocialUrl(url)).toMatchObject({ platform, handle }));
  it.each(['', 'hello', 'https://evil.com/x.com/me', 'https://x.com.evil.com/me', 'https://x.com/home', 'https://x.com/', 'https://user:pw@x.com/me', 'javascript:alert(1)', 'https://www.linkedin.com/company/kiti', 'https://x.com/<script>'])('refuses %s', (url) => expect(() => parseSocialUrl(url)).toThrow());
  it('names number-only Facebook profiles safely', () => expect(usernameFrom(parseSocialUrl('https://facebook.com/profile.php?id=100012345678'))).toBe('Player345678'));
});

const sound = (q) => {
  expect(q.options).toHaveLength(4);
  expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
  expect(q.correctIndex).toBeGreaterThanOrEqual(0);
  expect(q.options.every((o) => o !== '' && !/undefined|NaN/.test(o))).toBe(true);
  expect(q.text).not.toMatch(/undefined|NaN/);
  expect(q.timeLimitMs).toBeGreaterThanOrEqual(10000);
  expect(q.timeLimitMs).toBeLessThanOrEqual(30000);
};
describe('question generators', () => {
  for (const level of ['standard', 'advanced']) {
    for (const [name, make] of Object.entries(MATH[level])) it(`${level} ${name} always has four different answers`, () => { for (let i = 0; i < (name === 'sudoku' ? 40 : 400); i++) sound(make()); });
    for (const [cat, list] of Object.entries(GENERATORS)) it(`${level} ${cat} always has four different answers`, () => { for (const make of list[level]) for (let i = 0; i < 300; i++) sound(make()); });
  }
  it('gets arithmetic right', () => {
    for (let i = 0; i < 300; i++) {
      const q = MATH.standard.bodmas();
      const js = q.text.replace(' = ?', '').replace(/×/g, '*');
      expect(Number(q.options[q.correctIndex].replace(/,/g, ''))).toBe(Function(`return ${js}`)());
      const a = MATH.standard.findX(), [, k, b, r] = /(\d+)x \+ (\d+) = (\d+)/.exec(a.text).map(Number);
      expect(k * Number(a.options[a.correctIndex]) + b).toBe(r);
    }
  });
  it.each([[4, 8], [6, 15], [9, 32]])('makes %i×%i Sudoku with one solution', (size, holes) => {
    for (let i = 0; i < 15; i++) {
      const { grid, full } = makePuzzle(size, holes);
      expect(grid.filter((x) => !x).length).toBeGreaterThan(3);
      expect(solve([...grid], size, 5)).toBe(1);
      for (let r = 0; r < size; r++) { expect(new Set(full.slice(r * size, r * size + size)).size).toBe(size); expect(new Set(full.filter((_, k) => k % size === r)).size).toBe(size); }
      full.forEach((v, k) => { if (grid[k]) expect(grid[k]).toBe(v); });
    }
  });
});
