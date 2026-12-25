// Quiz night: the same time every day, in Kenyan time (always three hours ahead of UTC).
const DAY = 86400000, EAT = 3 * 3600000;
export function nightAt(cfg, now = Date.now()) {
  if (cfg?.quiz_night !== true) return null;
  const from = Number(cfg.quiz_night_hour) * 3600000, length = Number(cfg.quiz_night_minutes) * 60000;
  if (!(from >= 0 && from < DAY && length > 0 && length < DAY)) return null;
  const midnight = Math.floor((now + EAT) / DAY) * DAY - EAT;
  // The night that is on now (it may have begun before midnight), or the next one.
  const start = [midnight - DAY + from, midnight + from, midnight + DAY + from].find((s) => now < s + length);
  return { start, end: start + length };
}
export const isOn = (night, now = Date.now()) => !!night && now >= night.start && now < night.end;
// 8 pm, or 8:30 pm
export function clock(at) {
  const d = new Date(at + EAT), h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}
