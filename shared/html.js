// Safe HTML templates, used by the browser and by the server.
const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENT[c]);

// html`...` escapes every value unless it is itself html`...` (or a list of them).
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const put = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : v == null ? '' : esc(v));
export const html = (parts, ...vals) => new Safe(parts.reduce((out, p, i) => out + put(vals[i - 1]) + p));
