// The last copy of a page's data, so it shows at once while the newest one is on its way.
// Only this browser has it, and logging out removes it.
import { store } from './dom.js';

const mem = new Map(), KEPT = ['dash']; // this one also survives closing the site
const who = () => String(store.get('account') ?? store.get('guest') ?? '').slice(-12);
export const saved = (key) => { const x = mem.get(key) ?? (KEPT.includes(key) ? store.get(`saved.${key}`) : null); return x && x.who === who() ? x : null; };
export function keep(key, data) {
  const x = { who: who(), at: Date.now(), data };
  mem.delete(key); mem.set(key, x);
  if (mem.size > 40) mem.delete(mem.keys().next().value);
  if (KEPT.includes(key)) store.set(`saved.${key}`, x);
}
export function forget() { mem.clear(); store.set('saved.dash', null); }

// Draws the saved copy first, then again only if something changed.
export async function quick(key, load, paint) {
  const old = saved(key);
  if (old) paint(old.data);
  const fresh = load().then((data) => { keep(key, data); if (!old || JSON.stringify(old.data) !== JSON.stringify(data)) paint(data); });
  return old ? void fresh.catch(() => {}) : fresh;
}
