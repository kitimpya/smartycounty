// Draws a share card on one of the torn-paper backgrounds and saves it as a JPG.
// Loaded only when someone asks for a card.
import { facts } from './facts.js';
import { SITE_HOST } from '../../shared/site.js';
import { logoSvg, LOGO_RATIO } from '../../shared/logo.js';
import { DEFAULT_LOOK, validLook } from '../../shared/wardrobe.js';
import { ROLES } from '../../shared/showcase.js';

export const SIZES = { square: [1080, 1080], x: [1200, 675], story: [1080, 1920] };
const DARK = { ink: '#FFFFFF', soft: '#D3E2D6', hot: '#A8F602', panel: 'rgba(6,20,12,.8)', edge: 'rgba(168,246,2,.4)', pInk: '#FFFFFF', pSoft: '#C3D2C6' };
// top: where the picture is cut from. box: the clear area for the content.
export const STYLES = {
  green: { name: 'Green', ...DARK, square: { top: 590, box: [146, 850] }, x: { top: 830, box: [106, 600] }, story: { top: 0, box: [220, 1470] } },
  black: { name: 'Black', ...DARK, square: { top: 432, box: [146, 968] }, x: { top: 870, box: [106, 600] }, story: { top: 0, box: [220, 1440] } },
};

const person = (code) => `/avatar/${validLook(code) ? code : DEFAULT_LOOK}.webp`;
const pictures = new Map();
// A picture that stalls or fails is asked for once more before giving up.
async function fetchPicture(src, tries = 2) {
  const i = new Image();
  let timer;
  try {
    i.src = src;
    await Promise.race([i.decode(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('The card is taking too long. Check your connection and try again.')), 7000); })]);
    return i;
  } catch (e) { if (tries > 1) return fetchPicture(src, tries - 1); throw e.name === 'EncodingError' ? new Error('A picture for the card did not load. Try again.') : e; } finally { clearTimeout(timer); }
}
function picture(src) {
  if (!pictures.has(src)) pictures.set(src, fetchPicture(src).catch((e) => { pictures.delete(src); throw e; }));
  return pictures.get(src);
}
let fonts;
const loadFonts = () => (fonts ??= (async () => {
  const f = new FontFace('Barlow Card', "url('/fonts/barlow-black-italic-v1.woff2')", { weight: '900', style: 'italic' });
  document.fonts.add(await f.load());
  await Promise.all(['500 40px Inter', '800 40px Inter'].map((x) => document.fonts.load(x)));
})().catch((e) => { fonts = null; throw e; }));
const FACE = { big: 'italic 900 PXpx "Barlow Card"', bold: '800 PXpx Inter', plain: '600 PXpx Inter' };

export async function paintCard(card, size, style = 'green') {
  const [W, H] = SIZES[size], S = STYLES[style], at = S[size], d = card.data, f = facts(card), duel = card.kind === 'match';
  const items = (d.showcase ?? []).slice(0, 3);
  const [bg, logo, mine, theirs, role, ...prizes] = await Promise.all([
    picture(`/cards/${style}.jpg`), picture(`data:image/svg+xml,${encodeURIComponent(logoSvg({ ink: '#FFFFFF', lime: '#A8F602', back: '#062614' }))}`), picture(person(d.avatar)),
    duel ? picture(person(d.rival.avatar)) : null, ROLES[d.role] ? picture(`/art/role/${d.role}.webp`) : null, ...items.map((i) => picture(`/art/${i}.webp`)), loadFonts(),
  ]);
  prizes.length = items.length;
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d');
  const text = (s, x, y, px, face = 'plain', color = S.ink, align = 'center', max = W * 0.86) => {
    c.textAlign = align; c.fillStyle = color;
    do { c.font = FACE[face].replace('PX', px); px -= 2; } while (c.measureText(s).width > max && px > 14);
    c.fillText(s, x, y);
    return c.measureText(s).width;
  };
  const drop = (on) => { c.shadowColor = on ? 'rgba(0,0,0,.45)' : 'transparent'; c.shadowBlur = on ? 26 : 0; c.shadowOffsetY = on ? 10 : 0; };
  const show = (img, cx, cy, h) => { const w = (h * img.width) / img.height; drop(true); c.drawImage(img, cx - w / 2, cy - h / 2, w, h); drop(false); };

  const srcH = Math.min(bg.height, (bg.width * H) / W);
  c.drawImage(bg, 0, Math.min(at.top, bg.height - srcH), bg.width, srcH, 0, 0, W, H);

  const pad = size === 'x' ? 52 : 64, tall = size === 'story', lh = tall ? 90 : size === 'x' ? 68 : 84, ly = tall ? 78 : size === 'x' ? 28 : 38;
  c.drawImage(logo, pad - 6, ly, lh * LOGO_RATIO, lh);
  text(SITE_HOST, W - pad, ly + lh * 0.62, tall ? 30 : 26, 'bold', '#FFFFFF', 'right', W * 0.42);

  // The content is laid out at one size, then scaled to fill the clear area.
  const [y0, y1] = at.box, room = y1 - y0, wide = size === 'x';
  const chips = f.chips.slice(0, 4);
  const plan = duel ? 720 : tall ? 960 : 640;
  const extra = tall && (items.length || (duel && role)) ? 230 : 0;
  const u = Math.min(room / (plan + extra), tall ? 1.3 : 1.18);
  const y = y0 + (room - (plan + extra) * u) / 2, X = W / 2, col = wide ? 360 : W * 0.29;

  const chipRow = (top) => {
    const gap = 14, w = Math.min((W - 2 * pad - gap * (chips.length - 1)) / chips.length, 300), h = 112 * u;
    let x = X - (w * chips.length + gap * (chips.length - 1)) / 2;
    for (const [k, v] of chips) {
      c.beginPath(); c.roundRect(x, top, w, h, 18); c.fillStyle = S.panel; c.fill();
      c.beginPath(); c.roundRect(x + 6, top + 6, w - 12, h - 12, 13); c.setLineDash([9, 7]); c.lineWidth = 2; c.strokeStyle = S.edge; c.stroke(); c.setLineDash([]);
      text(String(v), x + w / 2, top + h * (wide ? 0.5 : 0.53), (wide ? 50 : 46) * u, 'big', S.pInk, 'center', w - 34);
      text(k, x + w / 2, top + h * (wide ? 0.84 : 0.8), (wide ? 28 : 21) * u, 'plain', S.pSoft, 'center', w - 30);
      x += w + gap;
    }
  };
  const prizeRow = (list, cy, h) => {
    const step = Math.min(h * 1.12, (W - 2 * pad) / list.length);
    list.forEach((img, i) => show(img, X + (i - (list.length - 1) / 2) * step, cy, h));
  };

  if (duel) {
    text(f.title.toUpperCase(), X, y + 96 * u, 120 * u, 'big', S.hot);
    show(mine, X - col, y + 322 * u, 430 * u); show(theirs, X + col, y + 322 * u, 430 * u);
    text(`${d.score}–${d.rival.score}`, X, y + 384 * u, 158 * u, 'big', S.ink, 'center', 2 * col - 250 * u);
    for (const [who, dx] of [[d, -col], [d.rival, col]]) {
      text(who.username, X + dx, y + 562 * u, (wide ? 44 : 38) * u, 'bold', S.ink, 'center', W * 0.4);
      text(who.county, X + dx, y + (wide ? 600 : 596) * u, (wide ? 34 : 27) * u, 'plain', S.soft, 'center', W * 0.4);
    }
    chipRow(y + 612 * u);
    if (extra) prizeRow([role, ...prizes].filter(Boolean), y + (720 + 130) * u, 200 * u);
  } else if (tall) {
    show(mine, X, y + 262 * u, 560 * u);
    if (role) show(role, X + 262 * u, y + 420 * u, 190 * u);
    text(d.username, X, y + 580 * u, 52 * u, 'bold'); text(`Playing for ${d.county}`, X, y + 622 * u, 30 * u, 'plain', S.soft);
    text(f.big, X, y + 772 * u, 176 * u, 'big', S.hot);
    text(f.under, X, y + 822 * u, 38 * u, 'bold');
    chipRow(y + 846 * u);
    if (extra) prizeRow(prizes, y + (960 + 130) * u, 200 * u);
  } else {
    // Character on the left, numbers on the right.
    const lx = pad + 178 * u, left = lx + 176 * u, rx = (left + W - pad) / 2, rw = W - pad - left;
    show(mine, lx, y + 252 * u, 540 * u);
    if (role) show(role, lx + 118 * u, y + 424 * u, 142 * u);
    text(f.title.toUpperCase(), rx, y + 82 * u, 62 * u, 'big', S.hot, 'center', rw);
    text(f.big, rx, y + 262 * u, 200 * u, 'big', S.ink, 'center', rw);
    text(f.under, rx, y + 322 * u, (wide ? 44 : 36) * u, 'bold', S.ink, 'center', rw);
    text(d.username, rx, y + 414 * u, 46 * u, 'bold', S.hot, 'center', rw);
    text(`Playing for ${d.county}`, rx, y + 456 * u, (wide ? 36 : 28) * u, 'plain', S.soft, 'center', rw);
    chipRow(y + 526 * u);
  }

  text(`Check it: ${SITE_HOST}/r/${card.slug}`, pad, H - (tall ? 70 : wide ? 34 : 40), tall ? 34 : wide ? 24 : 27, 'bold', S.ink, 'left', W * 0.75);
  return canvas;
}
// canvas.toBlob waits for the browser to be idle, which can take seconds, so the picture is converted directly.
export async function drawCard(card, size, style) {
  const [, data] = (await paintCard(card, size, style)).toDataURL('image/jpeg', 0.92).split(',');
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
}
