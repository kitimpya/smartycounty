// The quiz night strip: counts down to it, then says how long is left.
import { html, render, $ } from './dom.js';
import { live, serverNow } from './live.js';
import { isOn, clock } from '../../shared/night.js';

const left = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
// A page left open overnight moves on to the next one by itself.
const next = () => { let { start, end } = live.night; const skip = Math.max(0, Math.ceil((serverNow() - end) / 86400000)) * 86400000; return { start: start + skip, end: end + skip }; };
export const nightOn = () => !!live.night && isOn(next(), serverNow());
export const nightEnds = () => clock(live.night.end);
const strip = () => {
  const now = serverNow(), { start, end } = next();
  return now >= start
    ? html`<div class="night on" role="status"><b>Quiz night is on: double points</b><span>Ends in ${left(end - now)}</span></div>`
    : html`<div class="night"><b>Quiz night, ${clock(start)} to ${clock(end)} every day</b><span>Double points. Starts in ${left(start - now)}</span></div>`;
};
export function paintNight() { const box = $('#night'); if (box) render(box, live.night ? strip() : ''); }
setInterval(paintNight, 20000);
