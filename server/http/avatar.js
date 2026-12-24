// Pictures drawn on request (characters and share previews), kept on disk and drawn by a helper process.
import { fork } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layers, validLook, DEFAULT_LOOK } from '../../shared/wardrobe.js';

const dir = mkdtempSync(join(tmpdir(), 'countybattle-')), KEEP = 5000 /* pictures on disk */, REST_MS = 8000, JOBS_EACH = 250;
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const ready = new Map(), making = new Map(), waiting = new Map();
let helper = null, jobs = 0, next = 0, rest;

function start() {
  const h = helper = fork(fileURLToPath(new URL('./draw.js', import.meta.url)), { env: { ...process.env, MALLOC_ARENA_MAX: '1' }, execArgv: ['--max-old-space-size=96', '--max-semi-space-size=2'] });
  jobs = 0;
  h.on('message', ({ id, size, error }) => { const w = waiting.get(id); waiting.delete(id); if (error) w?.no(new Error(error)); else w?.ok(size); idle(); });
  h.on('exit', () => { if (helper === h) helper = null; for (const [id, w] of waiting) if (w.h === h) { waiting.delete(id); w.no(new Error('The picture helper stopped.')); } });
}
function idle() {
  clearTimeout(rest);
  if (!waiting.size) rest = setTimeout(() => { helper?.disconnect(); helper = null; }, jobs >= JOBS_EACH ? 0 : REST_MS).unref();
}
// Gives back { path, size, type }. The same picture is never drawn twice at once.
function draw(name, type, job) {
  const old = ready.get(name);
  if (old) { ready.delete(name); ready.set(name, old); return old; }
  if (!making.has(name)) {
    const out = join(dir, name);
    making.set(name, new Promise((ok, no) => {
      if (!helper) start();
      clearTimeout(rest);
      jobs++;
      const id = ++next;
      waiting.set(id, { ok, no, h: helper });
      helper.send({ id, out, ...job, ...(job.svg && { svg: job.svg() }) });
    }).then((size) => {
      const file = { path: out, size, type };
      ready.set(name, file);
      if (ready.size > KEEP) { const [k, f] = ready.entries().next().value; ready.delete(k); unlink(f.path).catch(() => {}); }
      return file;
    }).finally(() => making.delete(name)));
  }
  return making.get(name);
}
const pieces = (code, face) => layers(validLook(code) ? code : DEFAULT_LOOK).map((x) => (face ? `face-size/${x}` : x));
// kind: 'full' (600 x 900) or 'face' (160 x 160)
export const avatarImage = (code, kind = 'full') => draw(`${code}-${kind}.webp`, 'image/webp', { pieces: pieces(code, kind === 'face') });
export const previewImage = (slug, svg, people = {}) => draw(`og-${slug}.png`, 'image/png', { svg, people: Object.fromEntries(Object.entries(people).map(([k, code]) => [k, pieces(code)])) });
