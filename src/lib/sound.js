// Original music and sounds (scripts/audio). Nothing loads or plays until the first tap, and music and game sounds switch off separately or together.
import { store } from './dom.js';
import { LOOPS } from './loops.js';

const was = store.get('sound') !== false; // older visits kept one switch for both
let tunes = store.get('music') ?? was, fx = store.get('fx') ?? was;
let ctx, musicOut, fxOut, wanted = 'anthem', now = null, turn = 0;
const files = new Map();
const load = (name) => {
  if (!files.has(name)) files.set(name, fetch(`/audio/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((e) => { files.delete(name); throw e; }));
  return files.get(name);
};
export const soundState = () => ({ music: tunes, fx, any: tunes || fx });

function wake() {
  if (!tunes && !fx) return;
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ctx = new Ctx();
    musicOut = ctx.createGain(); musicOut.gain.value = 0.5; musicOut.connect(ctx.destination);
    fxOut = ctx.createGain(); fxOut.gain.value = 0.55; fxOut.connect(ctx.destination);
    for (const k of ['tap', 'correct', 'wrong', 'tick', 'go']) load(`fx-${k}`).catch(() => {});
  }
  if (ctx.state === 'suspended' && document.visibilityState === 'visible') ctx.resume().catch(() => {});
  if (tunes && now?.name !== wanted) start();
}
function fade(track, seconds) {
  clearTimeout(track.timer);
  track.gain.gain.cancelScheduledValues(ctx.currentTime);
  track.gain.gain.setTargetAtTime(0, ctx.currentTime, seconds / 3);
  setTimeout(() => { track.sources.forEach((s) => { try { s.stop(); } catch { /* already over */ } }); track.gain.disconnect(); }, seconds * 1500);
}
// After two passes the home page swaps between two tracks, because even a good tune wears out.
const OTHER = { anthem: 'savanna' };
async function start(pick) {
  const name = pick ?? wanted, mine = ++turn;
  if (now) { fade(now, 1.2); now = null; }
  if (!name) return;
  let buffer;
  try { buffer = await load(name); } catch { return; }
  if (mine !== turn || !tunes) return;
  const track = { name: wanted, gain: ctx.createGain(), sources: [] };
  track.gain.gain.value = 0; track.gain.gain.setTargetAtTime(1, ctx.currentTime, 0.7); track.gain.connect(musicOut);
  // Each pass starts exactly one loop after the last, while the old one rings out underneath.
  let at = ctx.currentTime + 0.08;
  let passes = 0;
  const next = () => {
    if (++passes > (pick ? 1 : 2) && (pick || OTHER[name])) { fade(track, 3); now = null; start(pick ? undefined : OTHER[name]); return; }
    const s = ctx.createBufferSource();
    s.buffer = buffer; s.connect(track.gain); s.start(at);
    track.sources = [...track.sources.slice(-1), s];
    at += LOOPS[name];
    track.timer = setTimeout(next, Math.max(0, (at - ctx.currentTime - 1.5) * 1000));
  };
  next();
  now = track;
}
export function music(name) { wanted = name; if (ctx && tunes && now?.name !== name) start(); }
// raise: semitones up, so each right answer in a row sounds a little brighter.
export async function play(name, volume = 1, raise = 0) {
  if (!fx || !ctx || ctx.state !== 'running') return;
  try {
    const b = await load(`fx-${name}`), s = ctx.createBufferSource(), g = ctx.createGain();
    g.gain.value = volume; s.buffer = b; s.playbackRate.value = 2 ** (raise / 12); s.connect(g).connect(fxOut); s.start();
    if (b.duration > 2 && now) { const m = musicOut.gain; m.cancelScheduledValues(ctx.currentTime); m.setTargetAtTime(0.16, ctx.currentTime, 0.12); m.setTargetAtTime(0.5, ctx.currentTime + b.duration - 1.4, 0.7); } // music steps back
  } catch { /* a missing sound never stops the game */ }
}
function apply() {
  store.set('music', tunes); store.set('fx', fx);
  if (tunes || fx) wake();
  if (!tunes) { turn++; if (now) { fade(now, 0.3); now = null; } }
}
export function toggleMusic() { tunes = !tunes; apply(); }
export function toggleFx() { fx = !fx; apply(); }
// The speaker button: silence everything, or bring back what was playing before.
export function toggleSound() {
  if (tunes || fx) { store.set('before', { tunes, fx }); tunes = fx = false; } else ({ tunes, fx } = store.get('before') ?? { tunes: true, fx: true });
  apply();
}
for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, { passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.visibilityState === 'hidden') ctx.suspend().catch(() => {}); else if (tunes || fx) ctx.resume().catch(() => {}); });
