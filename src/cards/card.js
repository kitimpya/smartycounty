// Draws a share card with the Canvas API. Loaded only when someone asks for one.
import { facts } from './facts.js';
import { cfg } from '../lib/net.js';
import { logoSvg, LOGO_RATIO } from '../../shared/logo.js';

const SIZES = { square: [1080, 1080], x: [1200, 675], story: [1080, 1920] };
const C = { bg: '#080D14', card: '#111923', line: '#263241', lime: '#8CFF00', white: '#FFFFFF', grey: '#94A3B8', gold: '#FACC15' };

export async function drawCard(card, size) {
  const [W, H] = SIZES[size];
  await Promise.all(['500 40px Inter', '800 40px Inter'].map((f) => document.fonts.load(f)));
  const logo = new Image();
  logo.src = `data:image/svg+xml,${encodeURIComponent(logoSvg())}`;
  await logo.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d');
  const wide = size === 'x', tall = size === 'story';
  const f = facts(card), d = card.data;

  const text = (s, x, y, px, { weight = 800, color = C.white, align = 'left', max = W } = {}) => {
    c.textAlign = align;
    c.fillStyle = color;
    let p = px;
    do { c.font = `${weight} ${p}px Inter, system-ui, sans-serif`; p -= 2; } while (c.measureText(s).width > max && p > 16);
    c.fillText(s, x, y);
  };
  const box = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

  // Woven hem with a running stitch, like the panels on the site.
  c.fillStyle = C.bg; c.fillRect(0, 0, W, H);
  const m = tall ? 48 : 30, hem = wide ? 26 : 34;
  box(m, m, W - 2 * m, H - 2 * m, 52); c.fillStyle = '#6FC400'; c.fill();
  c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 3;
  for (let i = -H; i < W; i += 10) { c.beginPath(); c.moveTo(i, H); c.lineTo(i + H, 0); c.stroke(); }
  c.restore();
  c.setLineDash([18, 12]); c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = '#fff';
  box(m + hem / 2, m + hem / 2, W - 2 * m - hem, H - 2 * m - hem, 42); c.stroke(); c.setLineDash([]);
  box(m + hem, m + hem, W - 2 * (m + hem), H - 2 * (m + hem), 30); c.fillStyle = C.card; c.fill();

  const L = m + hem + (wide ? 44 : 56), R = W - L, inner = R - L;
  let y = m + hem + (tall ? 130 : wide ? 72 : 92);
  const lh = wide ? 60 : tall ? 100 : 74;
  c.drawImage(logo, L - 4, y - lh * (tall ? 0.68 : 0.88), lh * LOGO_RATIO, lh);
  text(new URL(cfg.url).host, R, y, wide ? 24 : 28, { weight: 500, color: C.grey, align: 'right' });

  const rows = wide ? f.rows.slice(0, 4) : f.rows, rowH = wide ? 62 : tall ? 104 : 74;
  const colour = f.title === 'Draw' ? C.gold : C.lime;
  if (wide) {
    const half = inner * 0.54;
    text(f.title, L, 196, 44, { color: colour, max: half });
    text(f.big, L - 6, 352, 172, { max: half });
    text(f.under, L, 404, 30, { weight: 500, color: C.grey, max: half });
    text(d.username, L, 478, 40, { max: half });
    text(`Playing for ${d.county}`, L, 518, 28, { weight: 500, color: C.grey, max: half });
    y = 196;
    for (const [k, v] of rows) { text(k, L + half + 40, y, 26, { weight: 500, color: C.grey, max: 230 }); text(String(v), R, y, 32, { align: 'right', max: 230 }); y += 18; c.fillStyle = C.line; c.fillRect(L + half + 40, y, inner - half - 40, 2); y += rowH - 18; }
  } else {
    y += tall ? 270 : 106;
    text(f.title, L, y, tall ? 76 : 60, { color: colour, max: inner });
    y += tall ? 300 : 205;
    text(f.big, L - 8, y, tall ? 320 : 230, { max: inner });
    y += tall ? 84 : 60;
    text(f.under, L, y, tall ? 46 : 38, { weight: 500, color: C.grey, max: inner });
    y += tall ? 170 : 88;
    text(d.username, L, y, tall ? 68 : 52, { max: inner });
    y += tall ? 62 : 46;
    text(`Playing for ${d.county}`, L, y, tall ? 42 : 34, { weight: 500, color: C.grey, max: inner });
    y += tall ? 130 : 70;
    const room = Math.floor((H - m - hem - (tall ? 150 : 76) - y) / rowH) + 1;
    for (const [k, v] of rows.slice(0, room)) { text(k, L, y, tall ? 38 : 30, { weight: 500, color: C.grey, max: inner * 0.6 }); text(String(v), R, y, tall ? 44 : 34, { align: 'right', max: inner * 0.38 }); c.fillStyle = C.line; c.fillRect(L, y + rowH * 0.3, inner, 2); y += rowH; }
  }
  text(`Check this result: ${new URL(cfg.url).host}/r/${card.slug}`, L, H - m - hem - (tall ? 60 : wide ? 26 : 34), wide ? 22 : tall ? 32 : 26, { weight: 500, color: C.grey, max: inner });
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('The card could not be made. Try again.'))), 'image/png'));
}
