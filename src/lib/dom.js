const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENT[c]);

// html`...` escapes every value unless it is itself html`...` (or a list of them).
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const put = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : v == null ? '' : esc(v));
export const html = (parts, ...vals) => new Safe(parts.reduce((out, p, i) => out + put(vals[i - 1]) + p));
export const render = (el, content) => { el.innerHTML = put(content); };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const n = (x) => Number(x ?? 0).toLocaleString('en-GB');
export const ago = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('sc.' + k)); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem('sc.' + k); else localStorage.setItem('sc.' + k, JSON.stringify(v)); } catch { /* storage is off */ } },
};

export function toast(message, action) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.append(message);
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { el.remove(); action.run(); };
    el.append(b);
  }
  const box = $('#toasts');
  while (box.children.length > 2) box.firstChild.remove();
  box.append(el);
  setTimeout(() => el.remove(), action ? 15000 : 4500);
}

// Opens a dialog. The promise gives back the form's values, or null if it was closed.
export function dialog(content) {
  return new Promise((done) => {
    const d = document.createElement('dialog');
    render(d, content);
    document.body.append(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('submit', (e) => { e.preventDefault(); d.result = { ...Object.fromEntries(new FormData(e.target)), button: e.submitter?.value }; d.close(); });
    d.addEventListener('close', () => { d.remove(); done(d.result ?? null); });
    d.showModal();
  });
}
export const confirmBox = async (title, text, yes, danger) => !!(await dialog(html`<form><h2>${title}</h2><p class="muted">${text}</p><div class="row"><button class="btn ${danger ? 'danger' : 'primary'}">${yes}</button><button type="button" class="btn" data-close>Cancel</button></div></form>`));

export const reportBox = (title, reasons) => dialog(html`<form class="stack"><h2>${title}</h2>
  <div class="field"><label for="reason">What is wrong?</label><select class="input" id="reason" name="reason">${reasons.map((r) => html`<option>${r}</option>`)}</select></div>
  <div class="field"><label for="details">Details (optional)</label><textarea class="input" id="details" name="details" rows="3" maxlength="1000"></textarea></div>
  <div class="row"><button class="btn primary">Send report</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
