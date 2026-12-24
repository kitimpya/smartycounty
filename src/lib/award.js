// The moment a trophy, medal or badge is won: light rays, a bouncing 3D prize, confetti and a fanfare.
import { html, render, $ } from './dom.js';
import { art, itemName } from './art.js';
import { play } from './sound.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLOURS = ['#A8F602', '#FFFFFF', '#1FA35A', '#0E7A3B', '#D7FF7A'];

function confetti(canvas, count = 130) {
  const c = canvas.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2), W = (canvas.width = canvas.clientWidth * k), H = (canvas.height = canvas.clientHeight * k);
  const bits = Array.from({ length: count }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.5, v = (0.55 + Math.random() * 0.75) * H * 0.95; return { x: W / 2, y: H * 0.46, vx: Math.cos(a) * v * 0.75, vy: Math.sin(a) * v, r: Math.random() * 6, s: (Math.random() - 0.5) * 12, w: (5 + Math.random() * 7) * k, c: COLOURS[i % COLOURS.length], round: i % 4 === 0 }; });
  let last = performance.now(), life = 0;
  const step = (t) => {
    const d = Math.min(0.04, (t - last) / 1000); last = t; life += d;
    c.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.vy += H * 1.25 * d; b.vx *= 1 - 0.9 * d; if (b.vy > H * 0.42) b.vy = H * 0.42;
      b.x += b.vx * d; b.y += b.vy * d; b.r += b.s * d;
      c.save(); c.translate(b.x, b.y); c.rotate(b.r); c.globalAlpha = Math.max(0, Math.min(1, 4.2 - life)); c.fillStyle = b.c;
      if (b.round) { c.beginPath(); c.arc(0, 0, b.w * 0.45, 0, 7); c.fill(); } else { c.scale(1, Math.cos(b.r * 1.7)); c.fillRect(-b.w / 2, -b.w * 0.3, b.w, b.w * 0.6); }
      c.restore();
    }
    if (life < 4.2 && canvas.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// items: 'trophy/math-gold', 'medal/on-fire', 'role/gamer'. Shows them one after another.
export async function celebrate(items, names = {}) {
  for (const [i, id] of items.entries()) {
    await new Promise((done) => {
      const d = document.createElement('dialog'), kind = id.split('/')[0];
      d.className = 'award';
      d.setAttribute('aria-labelledby', 'award-name');
      render(d, html`<div class="award-in"><div class="rays" aria-hidden="true"></div><canvas aria-hidden="true"></canvas>
        <p class="eyebrow">${{ trophy: 'New trophy', medal: 'New medal', role: 'New badge' }[kind]}</p>
        <div class="prize">${art(id, '', 260)}<i class="shine" aria-hidden="true" style="--art:url('/art/${id}.webp')"></i></div>
        <h2 id="award-name">${names[id] ?? itemName(id)}</h2><p class="muted">${{ trophy: 'You have earned it with your points.', medal: 'Your winning streak did this.', role: 'It now shows on your profile and cards.' }[kind]}</p>
        <button class="btn primary big" data-close autofocus>${i < items.length - 1 ? 'Next' : 'Keep going'}</button></div>`);
      document.body.append(d);
      d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
      d.addEventListener('close', () => { d.remove(); done(); });
      const img = $('.prize img', d);
      img.loading = 'eager';
      const go = () => { if (d.isConnected && !d.open) { d.showModal(); play('award'); if (!calm()) setTimeout(() => confetti($('canvas', d)), 420); } };
      (img.decode?.() ?? Promise.resolve()).catch(() => {}).then(go);
    });
  }
}
