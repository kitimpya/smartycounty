import { html } from './dom.js';
const svg = (inner) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
export const ICONS = {
  general: svg(html`<path d="M9.500 18h5M10.500 21h3M12 3a6 6 0 0 0-3.700 10.700c.8.700 1.200 1.400 1.200 2.300h5c0-.9.400-1.600 1.200-2.300A6 6 0 0 0 12 3z"/>`),
  math: svg(html`<path d="M4 7h6M7 4v6M14 7h6M4.800 14.800l4.400 4.400M9.200 14.800l-4.400 4.400M14 15.200h6M14 18.800h6"/>`),
  technology: svg(html`<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>`),
  science: svg(html`<path d="M9.500 3h5M10.500 3v6L5 18.500A1.700 1.700 0 0 0 6.500 21h11a1.700 1.700 0 0 0 1.500-2.500L13.500 9V3M7.800 15h8.400"/>`),
  football: svg(html`<circle cx="12" cy="12" r="9"/><path d="M12 8.200l3.800 2.800-1.500 4.400H9.700L8.200 11zM12 3v5.200M20.500 9.200L15.800 11M17.400 19.200l-3.100-3.800M6.600 19.200l3.100-3.800M3.500 9.200L8.200 11"/>`),
  geography: svg(html`<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.600 2.500 3.900 5.500 3.900 9s-1.300 6.500-3.900 9c-2.600-2.500-3.900-5.500-3.900-9S9.400 5.500 12 3z"/>`),
};
