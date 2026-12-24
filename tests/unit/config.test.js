import { describe, expect, it } from 'vitest';
Object.assign(process.env, { DATABASE_URL: 'postgresql://postgres@127.0.0.1/x', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' });
const { databaseAddress } = await import('../../server/config.js');
const at = (p) => `postgresql://postgres.abc:${p}@aws-0-eu-west-2.pooler.supabase.com:5432/postgres`;

describe('the database address', () => {
  it.each(['simple123', 'a#b?c', 'p@ss/w:rd', '50%off', 'a b'])('accepts the password %s', (p) => {
    const u = new URL(databaseAddress(at(p)));
    expect([decodeURIComponent(u.password), u.hostname, u.port, u.pathname]).toEqual([p, 'aws-0-eu-west-2.pooler.supabase.com', '5432', '/postgres']);
  });
  it('leaves an encoded password as it is', () => expect(databaseAddress(at('p%40ss'))).toBe(at('p%40ss')));
  it('explains placeholders and other mistakes', () => {
    for (const p of ['[YOUR-PASSWORD]', 'YOUR-DATABASE-PASSWORD']) expect(() => databaseAddress(at(p))).toThrow(/real database password/);
    expect(() => databaseAddress('https://x.supabase.co')).toThrow(/Session pooler/);
  });
});
