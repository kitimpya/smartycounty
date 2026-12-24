// Dresses a character on the server, so a leaderboard loads one small picture per player.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LOOK, layers, validLook } from '../../shared/wardrobe.js';

sharp.cache(false);
sharp.concurrency(1);
const path = (x) => fileURLToPath(new URL(`../../dist/wear/${x}.webp`, import.meta.url));
const done = new Map();

// Only two are drawn at a time, which keeps memory low on small servers.
let free = 2;
const line = [];
async function turn(work) {
  if (free) free--; else await new Promise((r) => line.push(r));
  try { return await work(); } finally { if (line.length) line.shift()(); else free++; }
}

// kind: 'full' (600 x 900) or 'face' (160 x 160, from pieces stored at that size)
export function avatarImage(code, kind = 'full', format = 'webp') {
  if (!validLook(code)) code = DEFAULT_LOOK;
  const key = `${code}-${kind}-${format}`, old = done.get(key);
  if (old) { done.delete(key); done.set(key, old); return old; }
  const [first, ...rest] = layers(code).map((x) => path(kind === 'face' ? `face-size/${x}` : x));
  const made = turn(() => { const img = sharp(first).composite(rest.map((input) => ({ input }))); return format === 'png' ? img.png({ compressionLevel: 4 }).toBuffer() : img.webp({ quality: 86, effort: 2 }).toBuffer(); });
  made.catch(() => done.delete(key));
  done.set(key, made);
  if (done.size > 800) done.delete(done.keys().next().value);
  return made;
}
