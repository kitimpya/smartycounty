// The dashboard frame shared by players and admins: a side menu on computers, a swipeable strip on phones.
import { html, render, $, $$, n } from './dom.js';

const icon = (d) => html`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
export const DI = {
  grid: icon('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'), person: icon('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500a7.500 7.500 0 0 1 15 0'),
  cup: icon('M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a4 4 0 0 0 3.500 4M17 6h3v1a4 4 0 0 1-3.500 4M12 14v3.500M8.500 20.500h7M10 17.500h4v3h-4z'), swords: icon('M5 4l9.500 9.500M19 4l-9.500 9.500M13 16l3-3M11 16l-3-3M15 14.500l4.500 4.500M9 14.500L4.500 19'),
  card: icon('M4 6.500A1.500 1.500 0 0 1 5.500 5h13A1.500 1.500 0 0 1 20 6.500v11a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500zM4 15l4.500-4 3.500 3 3-2.500 5 4.500'), link: icon('M10 14a4.200 4.200 0 0 0 6 0l3-3a4.200 4.200 0 0 0-6-6l-1 1M14 10a4.200 4.200 0 0 0-6 0l-3 3a4.200 4.200 0 0 0 6 6l1-1'),
  cog: icon('M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5'), flame: icon('M12 3c1 4 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .300 1.500 1 2 1.500 2 .500-3-.500-5 1.500-8z'), flag: icon('M5 21V4M5 5h12l-2.500 4L17 13H5'),
  rank: icon('M5 20v-7h4v7M10 20V5h4v15M15 20v-11h4v11M3.500 20h17'), help: icon('M4 5h16v11H9l-5 4zM9 9h6M9 12h4'), list: icon('M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010'), spark: icon('M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'),
  people: icon('M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.500a3.500 3.500 0 0 1 0 6.500M17.500 14.500A6 6 0 0 1 21 20'), cash: icon('M3.500 6.500h17v11h-17zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM6.500 9.500v5M17.500 9.500v5'), clock: icon('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500V12l3 2'),
};
const ARROW = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>`;

// groups: [['Heading', [[id, label, icon, count]]]]
export const dashFrame = ({ groups, tab, top, promo }) => html`<div class="dash wrap"><aside class="dash-side">${top ?? ''}<nav class="dash-nav" aria-label="Dashboard">${groups.map(([title, list]) => html`<p>${title}</p>${list.map(([id, label, i, count]) => html`<button type="button" data-act="tab" data-id="${id}" ${id === tab ? html`aria-current="page"` : ''}>${i}<span>${label}</span>${count ? html`<b data-count="${id}">${n(count)}</b>` : ''}</button>`)}`)}</nav>${promo ? html`<div class="dash-promo">${promo}</div>` : ''}</aside><div class="dash-main" id="panel"></div></div>`;
export function markTab(id) {
  $$('.dash-nav button').forEach((b) => { if (b.dataset.id === id) { b.setAttribute('aria-current', 'page'); const strip = b.parentElement; strip.scrollTo({ left: b.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); } else b.removeAttribute('aria-current'); });
}
export const dashHead = (title, sub, extra) => html`<div class="dash-head"><div><h1>${title}</h1><p class="muted">${sub}</p></div>${extra ? html`<div class="row">${extra}</div>` : ''}</div>`;
// One headline number. `foot` is [label, href or data-act]
export const stat = ({ icon: i, title, sub, value, chip, foot, main }) => html`<section class="stat ${main ? 'main' : ''}"><div class="stat-top"><span class="stat-icon">${i}</span><div><h2>${title}</h2><p>${sub}</p></div></div><p class="stat-value num">${value}${chip ? html`<small>${chip}</small>` : ''}</p>${foot ? (foot[1].startsWith('/') ? html`<a class="stat-foot" href="${foot[1]}">${foot[0]}${ARROW}</a>` : html`<button type="button" class="stat-foot" data-act="tab" data-id="${foot[1]}">${foot[0]}${ARROW}</button>`) : ''}</section>`;

// One series of bars. rows: [{ label, full, value, more: [[name, value]] }]
const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 4, 5, 10].map((k) => k * p).find((k) => k >= v); };
export function bars(rows, unit) {
  const top = nice(Math.max(4, ...rows.map((r) => r.value))), ticks = [top, top * 0.75, top / 2, top / 4, 0].filter(Number.isInteger), every = rows.length > 14 ? 5 : rows.length > 7 ? 2 : 1;
  return html`<div class="chart"><div class="chart-y" aria-hidden="true">${ticks.map((t) => html`<span style="bottom:${(t / top) * 100}%">${n(t)}</span>`)}</div>
    <div class="chart-plot" role="group" aria-label="${unit} chart">${ticks.map((t) => html`<i class="chart-line" style="bottom:${(t / top) * 100}%"></i>`)}${rows.map((r, i) => html`<button type="button" class="bar-hit ${i === rows.length - 1 ? 'latest' : ''}" data-tip="${i}" aria-label="${r.full}: ${n(r.value)} ${unit}${r.more.map(([k, v]) => `, ${k} ${v}`).join('')}"><span class="bar-mark" style="height:${(r.value / top) * 100}%"></span></button>`)}<div class="chart-tip" hidden></div></div>
    <div class="chart-x" aria-hidden="true">${rows.map((r, i) => html`<span>${(rows.length - 1 - i) % every ? '' : r.label}</span>`)}</div></div>
    <details class="chart-table"><summary>See the numbers</summary><div class="table-box"><table><thead><tr><th class="l">When</th><th>${unit}</th>${rows[0].more.map(([k]) => html`<th>${k}</th>`)}</tr></thead><tbody>${[...rows].reverse().map((r) => html`<tr><td class="l">${r.full}</td><td>${n(r.value)}</td>${r.more.map(([, v]) => html`<td>${v}</td>`)}</tr>`)}</tbody></table></div></details>`;
}
export function wireBars(root, rows, unit) {
  const plot = $('.chart-plot', root), tip = $('.chart-tip', root);
  if (!plot) return;
  const show = (b) => {
    const r = rows[b.dataset.tip];
    render(tip, html`<span>${r.full}</span><b>${n(r.value)} ${unit}</b>${r.more.map(([k, v]) => html`<span>${k} <strong>${v}</strong></span>`)}`);
    tip.hidden = false;
    const x = b.offsetLeft + b.offsetWidth / 2, w = tip.offsetWidth;
    tip.style.left = `${Math.min(plot.clientWidth - w, Math.max(0, x - w / 2))}px`;
    tip.style.bottom = `${Math.min(plot.clientHeight * 0.5, $('.bar-mark', b).offsetHeight + 12)}px`;
  };
  const hide = () => { tip.hidden = true; };
  $$('.bar-hit', plot).forEach((b) => { b.addEventListener('pointerenter', () => show(b)); b.addEventListener('focus', () => show(b)); b.addEventListener('click', () => show(b)); b.addEventListener('blur', hide); });
  plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
}
// On phones each table row becomes a small card, so every value needs its heading beside it.
export function labelCells(root) {
  $$('table', root).forEach((t) => { const heads = $$('thead th', t).map((h) => h.textContent.trim()); $$('tbody tr', t).forEach((r) => [...r.children].forEach((c, i) => { if (!heads[i] || c.dataset.label) return; c.dataset.label = heads[i]; const box = document.createElement('div'); box.append(...c.childNodes); c.append(box); })); });
}
