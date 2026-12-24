// Preview pictures for shared links, drawn on the server so they always show the real result.
import { Resvg } from '@resvg/resvg-js';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { avatarImage } from './avatar.js';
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
const BACK = `data:image/jpeg;base64,${readFileSync(new URL('../assets/preview.jpg', import.meta.url)).toString('base64')}`;
const person = async (code, cx, cy, h) => `<image x="${cx - h / 3}" y="${cy - h / 2}" width="${(h * 2) / 3}" height="${h}" href="data:image/png;base64,${(await avatarImage(code, 'full', 'png')).toString('base64')}"/>`;
const LIME = '#8CFF00', WHITE = '#FFFFFF', SOFT = '#C5D6CA';

function frame(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <image width="1200" height="675" href="${BACK}"/>
  <svg x="84" y="72" width="283" height="64" viewBox="${LOGO_BOX}">${logoShapes()}</svg>
  ${text(1112, 120, 26, WHITE, new URL(config.publicUrl).host, { bold: false, anchor: 'end' })}
  ${inner}</svg>`;
}

async function shareSvg({ kind, data: d }) {
  if (kind === 'match') {
    const word = { win: 'VICTORY', loss: 'FULL TIME', draw: 'DRAW' }[d.outcome];
    const [mine, theirs] = await Promise.all([person(d.avatar, 260, 310, 330), person(d.rival.avatar, 940, 310, 330)]);
    return frame(`${text(600, 215, 74, d.outcome === 'win' ? LIME : WHITE, word, { anchor: 'middle' })}
      ${mine}${theirs}
      ${text(600, 390, 130, WHITE, `${d.score}–${d.rival.score}`, { anchor: 'middle' })}
      ${text(260, 505, 40, WHITE, d.username, { anchor: 'middle', max: 420 })}${text(260, 545, 28, SOFT, d.county, { bold: false, anchor: 'middle' })}
      ${text(940, 505, 40, WHITE, d.rival.username, { anchor: 'middle', max: 330 })}${text(940, 545, 28, SOFT, d.rival.county, { bold: false, anchor: 'middle' })}
      ${text(600, 455, 26, SOFT, `${categoryById(d.category).name}, ${d.mode === 'ranked' ? 'ranked' : 'friendly'} match`, { bold: false, anchor: 'middle' })}`);
  }
  const big = { streak: [n(d.streak), 'wins in a row'], 'category-streak': [n(d.streak), `${d.category && categoryById(d.category).name} wins in a row`], 'national-rank': [d.nationalRank ? `#${n(d.nationalRank)}` : '–', 'in Kenya'], 'county-rank': [d.countyRank ? `#${n(d.countyRank)}` : '–', `in ${d.county}`], 'category-rank': [d.categoryRank ? `#${n(d.categoryRank)}` : '–', `in Kenya for ${d.category && categoryById(d.category).name}`], stats: [n(d.points), 'points'] }[kind];
  return frame(`${await person(d.avatar, 940, 372, 470)}${text(88, 250, 56, WHITE, d.username, { max: 640 })}${text(88, 302, 32, SOFT, `Playing for ${d.county}`, { bold: false })}
    ${text(82, 500, 190, LIME, big[0])}${text(88, 578, 42, WHITE, big[1])}`);
}

const homeSvg = () => frame(`${text(600, 240, 30, LIME, '47 COUNTIES. ONE CHAMPION.', { anchor: 'middle' })}
  ${text(600, 350, 84, WHITE, 'Which county is the', { anchor: 'middle' })}
  ${text(441, 450, 84, WHITE, 'smartest in', { anchor: 'middle' })}${text(843, 450, 84, LIME, 'Kenya?', { anchor: 'middle' })}
  ${text(600, 550, 32, SOFT, 'Battle a real person in a five-question quiz.', { bold: false, anchor: 'middle' })}`);

const cache = new Map();
export async function ogImage(slug) {
  if (cache.has(slug)) return cache.get(slug);
  let svg;
  if (slug === 'home') svg = homeSvg();
  else { const s = await getShare(slug); if (!s || s.voided) return null; svg = await shareSvg(s); }
  const png = new Resvg(svg, { font: FONTS }).render().asPng();
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  cache.set(slug, png);
  return png;
}
