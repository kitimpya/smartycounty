export const shift = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

// Days in a row with at least one quiz or match. One missed day a week is forgiven.
export function runOf(days, day) {
  const had = new Set(days), playedToday = had.has(day);
  let run = 0, rested = null, d = playedToday ? day : shift(day, -1);
  for (;;) {
    if (had.has(d)) run++;
    else if (had.has(shift(d, -1)) && (!rested || Date.parse(rested) - Date.parse(d) >= 7 * 86400000)) rested = d;
    else break;
    d = shift(d, -1);
  }
  return { days: run, today: playedToday };
}
