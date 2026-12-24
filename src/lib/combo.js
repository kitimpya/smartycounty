// The searchable county list. Works with touch, mouse, keyboard and screen readers.
import { html, render, $ } from './dom.js';
import { flag } from './art.js';
import { COUNTIES, countyById } from '../../shared/counties.js';

export const comboBox = (value, disabled) => html`<div class="combo"><input class="input" id="county" role="combobox" aria-expanded="false" aria-controls="county-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Search for your county" value="${value ? countyById(value).name : ''}" ${disabled ? html`disabled` : ''}><ul id="county-list" role="listbox" aria-label="Counties" hidden></ul></div>`;

export function wireCombo(root, value, onPick) {
  const input = $('#county', root), list = $('#county-list', root);
  let shown = [], at = -1, chosen = value;
  const draw = () => {
    render(list, shown.length ? shown.map((c, i) => html`<li role="option" id="co-${i}" data-i="${i}" aria-selected="${i === at}"><b class="with-flag">${flag(c.name)}${c.name}</b><span>${c.code}</span></li>`) : html`<li class="none">No county matches that.</li>`);
    if (at >= 0) { input.setAttribute('aria-activedescendant', `co-${at}`); list.children[at]?.scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  };
  const open = (all) => {
    const q = all ? '' : input.value.trim().toLowerCase().replace(/['’]/g, '');
    shown = COUNTIES.filter((c) => c.name.toLowerCase().replace("'", '').includes(q) || c.code.includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    at = q && shown.length ? 0 : -1;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    draw();
  };
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.value = chosen ? countyById(chosen).name : ''; };
  const take = (c) => { if (!c) return; chosen = c.id; close(); onPick(c.id); };
  input.addEventListener('focus', () => { input.select(); open(true); });
  input.addEventListener('click', () => { if (list.hidden) open(true); });
  input.addEventListener('input', () => open());
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) return open(true);
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % (shown.length || 1);
      draw();
    } else if (e.key === 'Enter' && !list.hidden) { e.preventDefault(); take(shown[at]); } else if (e.key === 'Escape') close();
  });
  list.addEventListener('pointerdown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => take(shown[e.target.closest('[data-i]')?.dataset.i]));
}
