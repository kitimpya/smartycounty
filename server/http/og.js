// Preview pictures for shared links, drawn on the server so they always show the real result.
import { Resvg } from '@resvg/resvg-js';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { getShare } from '../share.js';
import { esc } from './kit.js';
import { LOGO_BOX, logoShapes } from '../../shared/logo.js';
import { categoryById } from '../../shared/game.js';

const font = (f) => fileURLToPath(new URL(`../assets/${f}`, import.meta.url));
const FONTS = { fontFiles: [font('Inter-Medium.ttf'), font('Inter-ExtraBold.ttf')], loadSystemFonts: false, defaultFontFamily: 'Inter' };
const text = (x, y, size, fill, s, { bold = true, anchor = 'start', max } = {}) => {
  // Shrinks long names so they stay inside their column.
  const fit = max ? Math.min(size, max / (String(s).length * 0.6)) : size;
  return `<text x="${x}" y="${y}" font-family="${bold ? 'Inter Heavy' : 'Inter'}" font-size="${fit}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
};
const n = (x) => Number(x ?? 0).toLocaleString('en-GB');
const LIME = '#8CFF00', WHITE = '#FFFFFF', GREY = '#94A3B8', GOLD = '#FACC15';

function frame(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <rect width="1200" height="675" fill="#080D14"/>
  <rect x="28" y="28" width="1144" height="619" rx="36" fill="#111923" stroke="#263241" stroke-width="3"/>
  <rect x="44" y="44" width="1112" height="587" rx="24" fill="none" stroke="${LIME}" stroke-opacity=".75" stroke-width="3" stroke-dasharray="16 11" stroke-linecap="round"/>
  <svg x="84" y="72" width="283" height="64" viewBox="${LOGO_BOX}">${logoShapes()}</svg>
  ${text(1112, 120, 24, GREY, new URL(config.publicUrl).host, { bold: false, anchor: 'end' })}
  ${inner}</svg>`;
}

function shareSvg({ kind, data: d }) {
  if (kind === 'match') {
    const word = { win: 'VICTORY', loss: 'FULL TIME', draw: 'DRAW' }[d.outcome];
    return frame(`${text(600, 220, 50, d.outcome === 'win' ? LIME : d.outcome === 'draw' ? GOLD : WHITE, word, { anchor: 'middle' })}
      ${text(300, 305, 42, WHITE, d.username, { anchor: 'middle', max: 430 })}${text(300, 350, 28, GREY, d.county, { bold: false, anchor: 'middle' })}
      ${text(900, 305, 42, WHITE, d.rival.username, { anchor: 'middle', max: 430 })}${text(900, 350, 28, GREY, d.rival.county, { bold: false, anchor: 'middle' })}
      ${text(300, 500, 150, WHITE, d.score, { anchor: 'middle' })}${text(600, 485, 80, GREY, '–', { anchor: 'middle' })}${text(900, 500, 150, WHITE, d.rival.score, { anchor: 'middle' })}
      ${text(600, 585, 30, GREY, `${categoryById(d.category).name}, ${d.mode === 'ranked' ? 'ranked' : 'friendly'} match`, { bold: false, anchor: 'middle' })}`);
  }
  const big = { streak: [n(d.streak), 'wins in a row'], 'category-streak': [n(d.streak), `${d.category && categoryById(d.category).name} wins in a row`], 'national-rank': [d.nationalRank ? `#${n(d.nationalRank)}` : '–', 'in Kenya'], 'county-rank': [d.countyRank ? `#${n(d.countyRank)}` : '–', `in ${d.county}`], 'category-rank': [d.categoryRank ? `#${n(d.categoryRank)}` : '–', `in Kenya for ${d.category && categoryById(d.category).name}`], stats: [n(d.points), 'points'] }[kind];
  return frame(`${text(88, 250, 56, WHITE, d.username, { max: 1000 })}${text(88, 302, 32, GREY, `Playing for ${d.county}`, { bold: false })}
    ${text(82, 500, 190, LIME, big[0])}${text(88, 578, 42, WHITE, big[1])}`);
}

const homeSvg = () => frame(`${text(600, 240, 30, LIME, '47 COUNTIES. ONE CHAMPION.', { anchor: 'middle' })}
  ${text(600, 350, 84, WHITE, 'Which county is the', { anchor: 'middle' })}
  ${text(441, 450, 84, WHITE, 'smartest in', { anchor: 'middle' })}${text(843, 450, 84, LIME, 'Kenya?', { anchor: 'middle' })}
  ${text(600, 550, 32, GREY, 'Battle a real person in a five-question quiz.', { bold: false, anchor: 'middle' })}`);

const cache = new Map();
export async function ogImage(slug) {
  if (cache.has(slug)) return cache.get(slug);
  let svg;
  if (slug === 'home') svg = homeSvg();
  else { const s = await getShare(slug); if (!s || s.voided) return null; svg = shareSvg(s); }
  const png = new Resvg(svg, { font: FONTS }).render().asPng();
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  cache.set(slug, png);
  return png;
}
