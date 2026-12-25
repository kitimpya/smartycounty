import { describe, it, expect } from 'vitest';
import { nightAt, isOn, clock } from '../../shared/night.js';

const cfg = { quiz_night: true, quiz_night_hour: 20, quiz_night_minutes: 60 }, at = (t) => Date.parse(`${t}+03:00`);
describe('quiz night', () => {
  it('is 8 pm to 9 pm in Kenya', () => {
    const before = nightAt(cfg, at('2026-12-25T17:00:00'));
    expect([before.start, before.end]).toEqual([at('2026-12-25T20:00:00'), at('2026-12-25T21:00:00')]);
    expect(isOn(before, at('2026-12-25T19:59:59'))).toBe(false);
    expect(isOn(before, at('2026-12-25T20:00:00'))).toBe(true);
    expect(isOn(before, at('2026-12-25T21:00:00'))).toBe(false);
    expect(nightAt(cfg, at('2026-12-25T21:00:00')).start).toBe(at('2026-12-26T20:00:00'));
    expect(nightAt(cfg, at('2026-12-26T01:00:00')).start).toBe(at('2026-12-26T20:00:00'));
  });
  it('may run past midnight, and can be switched off', () => {
    const late = { ...cfg, quiz_night_hour: 23.5 };
    expect(isOn(nightAt(late, at('2026-12-26T00:10:00')), at('2026-12-26T00:10:00'))).toBe(true);
    expect(nightAt({ ...cfg, quiz_night: false })).toBe(null);
    expect(nightAt({ ...cfg, quiz_night_hour: 30 })).toBe(null);
  });
  it('writes the time simply', () => expect([clock(at('2026-12-25T20:00:00')), clock(at('2026-12-25T20:30:00')), clock(at('2026-12-25T00:00:00'))]).toEqual(['8 pm', '8:30 pm', '12 am']));
});
