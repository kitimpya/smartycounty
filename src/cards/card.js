// Draws a share card on one of the torn-paper backgrounds and saves it as a JPG.
// Loaded only when someone asks for a card.
import { facts } from './facts.js';
import { cfg } from '../lib/net.js';
import { logoSvg, LOGO_RATIO } from '../../shared/logo.js';
import { ROLES } from '../../shared/showcase.js';

export const SIZES = { square: [1080, 1080], x: [1200, 675], story: [1080, 1920] };
const DARK = { ink: '#FFFFFF', soft: '#D3E2D6', hot: '#A8F602', panel: 'rgba(6,20,12,.8)', edge: 'rgba(168,246,2,.4)', pInk: '#FFFFFF', pSoft: '#C3D2C6', logo: undefined };
const GOLD = { ink: '#08200F', soft: '#24401F', hot: '#00552A', panel: '#00401F', edge: 'rgba(168,246,2,.55)', pInk: '#A8F602', pSoft: '#E4F2D8', logo: undefined };
// top: where the picture is cut from. box: the clear area for the content. foot: colour of the last line.
export const STYLES = {
  green: { name: 'Forest', ...DARK, square: { top: 566, box: [150, 822], foot: '#08200F' }, x: { top: 850, box: [112, 592], foot: '#FFFFFF' }, story: { top: 0, box: [250, 1440], foot: '#08200F' } },
  gold: { name: 'Gold', ...GOLD, square: { top: 60, box: [298, 1000], foot: '#08200F' }, x: { top: 158, box: [200, 600], foot: '#08200F' }, story: { top: 0, box: [410, 1610], foot: '#FFFFFF' } },
  lime: { name: 'Night', ...DARK, square: { top: 432, box: [150, 960], foot: '#FFFFFF' }, x: { top: 870, box: [112, 592], foot: '#FFFFFF' }, story: { top: 0, box: [250, 1410], foot: '#FFFFFF' } },
  purple: { name: 'Purple', ...DARK, panel: 'rgba(20,4,34,.82)', square: { top: 100, box: [150, 970], foot: '#FFFFFF' }, x: { top: 200, box: [112, 592], foot: '#FFFFFF' }, story: { top: 0, box: [250, 1600], foot: '#FFFFFF' } },
};

const pictures = new Map();
function picture(src) {
  if (!pictures.has(src)) pictures.set(src, (async () => { const i = new Image(); i.src = src; await i.decode(); return i; })().catch((e) => { pictures.delete(src); throw e; }));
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
    picture(`/cards/${style}.jpg`), picture(`data:image/svg+xml,${encodeURIComponent(logoSvg())}`), picture(`/art/animal/${d.avatar || 'lion'}.svg`),
    duel ? picture(`/art/animal/${d.rival.avatar || 'elephant'}.svg`) : null, ROLES[d.role] ? picture(`/art/role/${d.role}.svg`) : null, ...items.map((i) => picture(`/art/${i}.svg`)), loadFonts(),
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
  if (style === 'purple') { c.fillStyle = 'rgba(8,2,14,.34)'; c.fillRect(0, 0, W, H); }

  const pad = size === 'x' ? 52 : 64, tall = size === 'story', lh = tall ? 118 : size === 'x' ? 68 : 84, ly = tall ? 78 : size === 'x' ? 28 : 38;
  c.drawImage(logo, pad - 6, ly, lh * LOGO_RATIO, lh);
  text(new URL(cfg.url).host, W - pad, ly + lh * 0.62, tall ? 34 : 26, 'bold', '#FFFFFF', 'right', W * 0.42);

  // The content is laid out at one size, then scaled to fill the clear area.
  const [y0, y1] = at.box, room = y1 - y0, wide = size === 'x';
  const chips = f.chips.slice(0, 4);
  const plan = duel ? 640 : wide ? 524 : 720;
  const extra = tall && (items.length || (duel && role)) ? 250 : 0;
  const u = Math.min(room / (plan + extra), duel ? (wide ? 0.86 : 1.18) : (wide ? 1 : 1.22), 1.4);
  let y = y0 + (room - (plan + extra) * u) / 2;
  const X = W / 2, col = wide ? 330 : W * 0.27;

  const chipRow = (top) => {
    const gap = 14, w = Math.min((W - 2 * pad - gap * (chips.length - 1)) / chips.length, 300), h = 112 * u;
    let x = X - (w * chips.length + gap * (chips.length - 1)) / 2;
    for (const [k, v] of chips) {
      c.beginPath(); c.roundRect(x, top, w, h, 18); c.fillStyle = S.panel; c.fill();
      c.beginPath(); c.roundRect(x + 6, top + 6, w - 12, h - 12, 13); c.setLineDash([9, 7]); c.lineWidth = 2; c.strokeStyle = S.edge; c.stroke(); c.setLineDash([]);
      text(String(v), x + w / 2, top + h * 0.53, 46 * u, 'big', S.pInk, 'center', w - 34);
      text(k, x + w / 2, top + h * 0.8, 21 * u, 'plain', S.pSoft, 'center', w - 30);
      x += w + gap;
    }
  };
  const prizeRow = (list, cy, h) => {
    const step = Math.min(h * 1.12, (W - 2 * pad) / list.length);
    list.forEach((img, i) => show(img, X + (i - (list.length - 1) / 2) * step, cy, h));
  };

  if (duel) {
    text(f.title.toUpperCase(), X, y + 104 * u, 128 * u, 'big', d.outcome === 'draw' && style !== 'gold' ? '#FFD43B' : S.hot);
    const mid = y + 262 * u, r = 246 * u;
    show(mine, X - col, mid, r); show(theirs, X + col, mid, r);
    text(`${d.score}–${d.rival.score}`, X, mid + 52 * u, 150 * u, 'big', S.ink, 'center', 2 * col - r - 16);
    for (const [who, dx] of [[d, -col], [d.rival, col]]) {
      text(who.username, X + dx, y + 432 * u, 40 * u, 'bold', S.ink, 'center', W * 0.4);
      text(who.county, X + dx, y + 472 * u, 29 * u, 'plain', S.soft, 'center', W * 0.4);
    }
    chipRow(y + 516 * u);
    if (extra) prizeRow([role, ...prizes].filter(Boolean), y + (640 + 145) * u, 210 * u);
  } else if (wide) {
    const lx = pad + 150 * u + 30;
    show(mine, lx, y + 150 * u, 280 * u);
    text(d.username, lx, y + 336 * u, 40 * u, 'bold', S.ink, 'center', 380); text(d.county, lx, y + 376 * u, 28 * u, 'plain', S.soft, 'center', 380);
    const rx = (lx + 190 + W - pad) / 2, rw = W - pad - lx - 190;
    text(f.title.toUpperCase(), rx, y + 74 * u, 60 * u, 'big', S.hot, 'center', rw);
    text(f.big, rx, y + 262 * u, 210 * u, 'big', S.ink, 'center', rw);
    text(f.under, rx, y + 330 * u, 34 * u, 'bold', S.soft, 'center', rw);
    chipRow(y + 402 * u);
    if (role) show(role, lx + 122 * u, y + 238 * u, 128 * u);
  } else {
    show(mine, X, y + 130 * u, 260 * u);
    if (role) show(role, X + 178 * u, y + 186 * u, 158 * u);
    text(d.username, X, y + 312 * u, 50 * u, 'bold'); text(`Playing for ${d.county}`, X, y + 354 * u, 30 * u, 'plain', S.soft);
    text(f.big, X, y + 516 * u, 184 * u, 'big', S.hot);
    text(f.under, X, y + 568 * u, 38 * u, 'bold');
    chipRow(y + 604 * u);
    if (extra) prizeRow(prizes, y + (720 + 145) * u, 210 * u);
  }

  text(`Check it: ${new URL(cfg.url).host}/r/${card.slug}`, pad, H - (tall ? 70 : wide ? 34 : 40), tall ? 34 : wide ? 24 : 27, 'bold', at.foot, 'left', W * 0.75);
  return canvas;
}
export const drawCard = async (card, size, style) => {
  const canvas = await paintCard(card, size, style);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('The card could not be made. Try again.'))), 'image/jpeg', 0.92));
};
