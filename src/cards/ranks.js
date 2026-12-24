// Draws a page of a ranking as a JPG in the sizes the big social apps ask for.
import { picture, loadFonts, FACE, toJpg } from './card.js';
import { SITE_HOST } from '../../shared/site.js';
import { logoSvg, LOGO_RATIO } from '../../shared/logo.js';
import { n } from '../lib/dom.js';

// id: [name, width, height, rows on a page, columns, where it fits]
export const SHAPES = {
  portrait: ['Portrait', 1080, 1350, 10, 1, 'Instagram, Facebook, LinkedIn'],
  square: ['Square', 1080, 1080, 8, 1, 'Any app'],
  tall: ['Tall', 1080, 1920, 16, 1, 'WhatsApp Status, TikTok, stories'],
  wide: ['Wide', 1600, 900, 10, 2, 'X, YouTube posts'],
  link: ['Short wide', 1200, 630, 8, 2, 'Facebook and LinkedIn links'],
  pin: ['Pin', 1000, 1500, 12, 1, 'Pinterest'],
  round: ['Round', 1080, 1080, 5, 1, 'Profile pictures'],
};
export const pagesOf = (rows, shape) => Math.max(1, Math.ceil(rows.length / SHAPES[shape][3]));
const LIME = '#A8F602', SOFT = '#C9D9CC';

export async function drawRanks({ title, sub, rows }, shape, page, back = 'green') {
  const [, W, H, per, cols] = SHAPES[shape], round = shape === 'round', short = shape === 'link', count = pagesOf(rows, shape);
  const [bg, logo] = await Promise.all([picture(`/cards/${back}.jpg`), picture(`data:image/svg+xml,${encodeURIComponent(logoSvg({ ink: '#FFFFFF', lime: LIME, back: '#062614' }))}`), loadFonts()]);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = canvas.getContext('2d');
  const text = (s, x, y, px, face, color, align = 'left', max = W) => {
    c.textAlign = align; c.fillStyle = color; c.textBaseline = 'alphabetic';
    do { c.font = FACE[face].replace('PX', px); px -= 1; } while (c.measureText(s).width > max && px > 12);
    c.fillText(s, x, y);
  };
  c.fillStyle = '#050B08'; c.fillRect(0, 0, W, H);
  if (round) { c.save(); c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 14, 0, 7); c.clip(); }
  const k = Math.max(W / bg.width, H / bg.height), sw = W / k, sh = H / k;
  c.drawImage(bg, (bg.width - sw) / 2, 0, sw, sh, 0, 0, W, H);
  c.fillStyle = 'rgba(2,14,8,.35)'; c.fillRect(0, 0, W, H);
  if (round) { c.restore(); c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 14, 0, 7); c.lineWidth = 12; c.strokeStyle = LIME; c.stroke(); }

  const pad = round ? 170 : Math.round(W * 0.055), X = W / 2;
  let top, bottom;
  if (round) {
    const lh = 72; c.drawImage(logo, X - (lh * LOGO_RATIO) / 2, 92, lh * LOGO_RATIO, lh);
    text(title.toUpperCase(), X, 262, 84, 'big', LIME, 'center', 700);
    text(sub, X, 308, 30, 'plain', SOFT, 'center', 720);
    top = 340; bottom = H - 190;
    text(SITE_HOST, X, H - 124, 32, 'bold', '#FFFFFF', 'center', 560);
    if (count > 1) text(`${page} of ${count}`, X, H - 82, 26, 'plain', SOFT, 'center', 300);
  } else {
    const lh = short ? 52 : W > 1300 ? 78 : 74, y = short ? 28 : Math.round(H * 0.035) + (shape === 'tall' ? 70 : 0);
    c.drawImage(logo, pad - 6, y, lh * LOGO_RATIO, lh);
    text(SITE_HOST, W - pad, y + lh * 0.64, short ? 23 : 30, 'bold', '#FFFFFF', 'right', W * 0.42);
    const big = short ? 60 : W > 1300 ? 96 : 104, ty = y + lh + big * (short ? 0.98 : 1.12);
    text(title.toUpperCase(), pad, ty, big, 'big', LIME, 'left', W - 2 * pad);
    text(sub, pad, ty + (short ? 28 : 46), short ? 21 : 31, 'plain', SOFT, 'left', W - 2 * pad);
    top = ty + (short ? 44 : 72); bottom = H - (short ? 52 : shape === 'tall' ? 170 : 86);
    const fy = bottom + (short ? 34 : 54);
    text('47 Counties. One Champion.', pad, fy, short ? 21 : 28, 'bold', '#FFFFFF');
    if (count > 1) text(`Page ${page} of ${count}`, W - pad, fy, short ? 21 : 28, 'plain', SOFT, 'right');
  }
  const list = rows.slice((page - 1) * per, page * per), lines = per / cols, gap = short ? 8 : 12, colGap = 24;
  const w = (W - 2 * pad - colGap * (cols - 1)) / cols, h = (bottom - top - gap * (lines - 1)) / lines, f = Math.min(h * 0.44, 44);
  list.forEach((r, i) => {
    const x = pad + Math.floor(i / lines) * (w + colGap), y = top + (i % lines) * (h + gap), mid = y + h / 2, best = r.points > 0 && r.rank <= 3;
    c.beginPath(); c.roundRect(x, y, w, h, Math.min(18, h / 4)); c.fillStyle = best ? 'rgba(20,92,46,.92)' : 'rgba(5,18,11,.82)'; c.fill();
    if (best) { c.lineWidth = 2; c.strokeStyle = 'rgba(168,246,2,.6)'; c.stroke(); }
    text(r.points > 0 ? String(r.rank) : '–', x + h * 0.55, mid + f * 0.4, f * 1.25, 'big', best ? LIME : '#FFFFFF', 'center', h);
    const left = x + h * 1.12, right = x + w - h * 0.32, room = w - h * 1.44 - w * 0.27;
    if (r.sub) { text(r.name, left, mid + f * 0.02, f * 0.86, 'bold', '#FFFFFF', 'left', room); text(r.sub, left, mid + f * 0.78, f * 0.56, 'plain', SOFT, 'left', room); } else text(r.name, left, mid + f * 0.36, f, 'bold', '#FFFFFF', 'left', room);
    text(`${n(r.points)} pts`, right, mid + f * 0.36, f * 0.92, 'bold', best ? LIME : '#FFFFFF', 'right', w * 0.26);
  });
  return toJpg(canvas);
}
