import { randomInt, createHash } from 'node:crypto';

export const int = (min, max) => randomInt(min, max + 1);
export const pick = (list) => list[randomInt(list.length)];
export const chance = (p) => randomInt(1000) < p * 1000;

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const sample = (list, n) => shuffle(list).slice(0, n);

// Shuffles the four options and works out where the right one landed.
export function build({ type, text, answer, wrong, explanation = '', seconds = 10, payload = null, questionId = null, fingerprint }) {
  const right = String(answer);
  const seen = new Set([right.toLowerCase()]);
  const others = [];
  for (const w of wrong) {
    const s = String(w);
    if (seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    others.push(s);
    if (others.length === 3) break;
  }
  if (others.length < 3) throw new Error(`Not enough wrong answers for: ${text}`);
  const options = shuffle([right, ...others]);
  return {
    questionId, type, text, payload, options,
    correctIndex: options.indexOf(right),
    explanation: explanation || `The answer is ${right}.`,
    timeLimitMs: seconds * 1000,
    fingerprint: fingerprint ?? createHash('md5').update(text + JSON.stringify(payload)).digest('hex'),
  };
}

// Believable wrong numbers: near misses first, then anything close by.
export function numbersNear(answer, extra = [], { min = -Infinity } = {}) {
  if (!Number.isSafeInteger(answer)) throw new Error(`numbersNear needs a whole number, got ${answer}`);
  const out = [];
  const add = (n) => { if (Number.isInteger(n) && n !== answer && n >= min && !out.includes(n)) out.push(n); };
  shuffle(extra).forEach(add);
  const spread = Math.max(3, Math.round(Math.abs(answer) * 0.15));
  const near = shuffle([1, -1, 2, -2, 10, -10]).map((d) => answer + d);
  near.slice(0, 3).forEach(add);
  for (let i = 0; out.length < 3 && i < 200; i++) add(answer + int(-spread, spread));
  for (let i = 1; out.length < 3; i++) add(answer + i);
  return out;
}
