import { build, int, pick, chance, numbersNear, shuffle } from './kit.js';
import { sudoku } from './sudoku.js';

const f = (n) => n.toLocaleString('en-GB');
const num = (type, text, answer, extra, explanation, seconds = 15, opts) =>
  build({ type, text, answer: f(answer), wrong: numbersNear(answer, extra, opts).map(f), explanation, seconds });
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const frac = (n, d) => { const g = gcd(n, d); return d / g === 1 ? String(n / g) : `${n / g}/${d / g}`; };
const pos = { min: 0 };

const standard = {
  addition() {
    const a = int(12, 99), b = int(12, 99);
    return num('addition', `${a} + ${b} = ?`, a + b, [a + b + 10, a + b - 10], `${a} + ${b} = ${a + b}.`);
  },
  subtraction() {
    const b = int(11, 79), a = b + int(8, 90);
    return num('subtraction', `${a} − ${b} = ?`, a - b, [a - b + 10, a - b - 10], `${a} − ${b} = ${a - b}.`, 15, pos);
  },
  multiplication() {
    const a = int(3, 12), b = int(4, 15);
    return num('multiplication', `${a} × ${b} = ?`, a * b, [a * (b + 1), a * (b - 1), (a + 1) * b], `${a} × ${b} = ${a * b}.`, 15, pos);
  },
  division() {
    const b = int(3, 12), q = int(4, 15);
    return num('division', `${b * q} ÷ ${b} = ?`, q, [q + 1, q - 1, q + 2], `${b} × ${q} = ${b * q}.`, 15, pos);
  },
  findX() {
    const a = int(2, 9), x = int(2, 12), b = int(3, 40);
    return num('find-x', `${a}x + ${b} = ${a * x + b}. Find x.`, x, [x + 2, x - 2, a], `${a}x = ${a * x}, so x = ${x}.`, 20, pos);
  },
  bodmas() {
    const a = int(2, 20), b = int(2, 9), c = int(2, 9);
    return num('bodmas', `${a} + ${b} × ${c} = ?`, a + b * c, [(a + b) * c, a * b + c], `Multiply first: ${b} × ${c} = ${b * c}, then add ${a}.`);
  },
  fraction() {
    const d = pick([3, 4, 5, 6, 8]), n = int(1, d - 1), k = int(2, 12);
    return num('fraction', `What is ${frac(n, d)} of ${d * k}?`, n * k, [k, d * k - n * k, (n + 1) * k], `${d * k} ÷ ${d} = ${k}, and ${k} × ${n} = ${n * k}.`, 20, pos);
  },
  percentage() {
    const p = pick([10, 20, 25, 50, 75]), base = int(2, 30) * 20;
    const a = (p * base) / 100;
    return num('percentage', `What is ${p}% of ${f(base)}?`, a, [a * 2, a / 2, a + 10], `${p}% of ${f(base)} is ${f(a)}.`, 20, pos);
  },
  squareRoot() {
    const n = int(4, 15);
    return num('square-root', `√${n * n} = ?`, n, [n + 1, n - 1, n + 2], `${n} × ${n} = ${n * n}.`, 15, pos);
  },
  missingNumber() {
    const b = int(6, 40), a = int(6, 40);
    return num('missing-number', `${a} + ? = ${a + b}. Which number is missing?`, b, [b + 10, b - 1, a + b], `${a + b} − ${a} = ${b}.`, 15, pos);
  },
  sequence() {
    const start = int(1, 20), step = int(3, 12);
    const s = [0, 1, 2, 3].map((i) => start + i * step), next = start + 4 * step;
    return num('sequence', `What comes next? ${s.join(', ')}, …`, next, [next + step, next - 1, next + 1], `Each number is ${step} more than the last.`, 20, pos);
  },
  mental() {
    const price = int(3, 18) * 10, n = int(2, 6);
    const change = 1000 - price * n;
    if (change <= 0) return standard.mental();
    return num('mental', `${n} loaves of bread cost KSh ${price} each. How much change do you get from KSh 1,000?`, change, [change + price, change - 100, price * n], `${n} × ${price} = ${price * n}, and 1,000 − ${price * n} = ${change}.`, 25, pos);
  },
  sudoku: () => sudoku('standard'),
};

const advanced = {
  multiplication() {
    const a = int(13, 39), b = int(12, 29), r = a * b;
    return num('multiplication', `${a} × ${b} = ?`, r, [r + 10, r - 10, r + a, r - b], `${a} × ${b} = ${f(r)}.`, 25);
  },
  division() {
    const b = int(12, 25), q = int(13, 45);
    return num('division', `${f(b * q)} ÷ ${b} = ?`, q, [q + 1, q - 1, q + 10], `${b} × ${q} = ${f(b * q)}.`, 25);
  },
  algebra() {
    const x = int(2, 15), a = int(5, 12), c = int(2, a - 1), b = int(-20, 20) || 7;
    const d = a * x + b - c * x;
    const sign = (n) => (n < 0 ? `− ${-n}` : `+ ${n}`);
    return num('algebra', `${a}x ${sign(b)} = ${c}x ${sign(d || 0)}. Find x.`, x, [x + 1, x - 1, -x, x + 3], `Take ${c}x from both sides: ${a - c}x = ${d - b}, so x = ${x}.`, 30);
  },
  simultaneous() {
    const x = int(3, 15), y = int(1, x - 1);
    return num('algebra', `x + y = ${x + y} and x − y = ${x - y}. Find x.`, x, [y, x + 1, x - 1], `Add the two equations: 2x = ${2 * x}, so x = ${x}.`, 30);
  },
  bodmas() {
    const a = int(3, 12), b = int(2, 9), c = int(2, 8), d = int(2, 9), r = (a + b) * c - d * d;
    return num('bodmas', `(${a} + ${b}) × ${c} − ${d}² = ?`, r, [a + b * c - d * d, (a + b) * c - 2 * d, r + 10], `${a + b} × ${c} = ${(a + b) * c}, then take away ${d * d}.`, 30);
  },
  fraction() {
    const [b, d] = pick([[3, 4], [2, 5], [3, 5], [4, 5], [2, 7], [5, 6], [3, 8]]);
    const a = int(1, b - 1), c = int(1, d - 1);
    const answer = frac(a * d + c * b, b * d);
    const wrong = shuffle([frac(a + c, b + d), frac(a * c, b * d), frac(a * d + c * b + 1, b * d), frac(a * d + c * b - 1, b * d), frac(a * d + c * b + 2, b * d), frac(a + c, b * d)]).filter((w) => w !== answer && w !== '0');
    return build({ type: 'fraction', text: `${a}/${b} + ${c}/${d} = ?`, answer, wrong, seconds: 30, explanation: `Over ${b * d}: ${a * d}/${b * d} + ${c * b}/${b * d} = ${answer}.` });
  },
  percentage() {
    const up = chance(0.5), p = pick([5, 12, 15, 20, 30, 35, 40]), base = int(4, 40) * 100;
    const diff = (p * base) / 100, r = up ? base + diff : base - diff;
    return num('percentage', `A price of KSh ${f(base)} ${up ? 'rises' : 'falls'} by ${p}%. What is the new price?`, r, [up ? base - diff : base + diff, r + 100, r - 100, diff], `${p}% of ${f(base)} is ${f(diff)}.`, 30, pos);
  },
  squareRoot() {
    const a = int(12, 25), b = int(3, 12);
    return num('square-root', `√${a * a} + ${b}² = ?`, a + b * b, [a + 2 * b, a + b * b + 1, a * b], `√${a * a} = ${a} and ${b}² = ${b * b}.`, 30);
  },
  missingNumber() {
    const a = int(6, 19), b = int(6, 19), c = int(5, 60);
    return num('missing-number', `${a} × ? − ${c} = ${a * b - c}. Which number is missing?`, b, [b + 1, b - 1, a], `${a * b - c} + ${c} = ${a * b}, and ${a * b} ÷ ${a} = ${b}.`, 30);
  },
  sequence() {
    const kind = pick(['squares', 'double', 'growing', 'fib']);
    let s, why;
    if (kind === 'squares') { const n = int(2, 9), k = int(1, 9); s = [0, 1, 2, 3, 4].map((i) => (n + i) ** 2 + k); why = `These are square numbers plus ${k}.`; }
    else if (kind === 'double') { const k = int(1, 6), a = int(2, 9); s = [a]; while (s.length < 5) s.push(s.at(-1) * 2 + k); why = `Double each number and add ${k}.`; }
    else if (kind === 'growing') { const d = int(2, 6); s = [int(1, 15)]; for (let i = 1; i < 5; i++) s.push(s.at(-1) + d * i); why = `The gap grows by ${d} each time.`; }
    else { s = [int(1, 9), int(2, 12)]; while (s.length < 5) s.push(s.at(-1) + s.at(-2)); why = 'Each number is the sum of the two before it.'; }
    const next = s[4];
    return num('sequence', `What comes next? ${s.slice(0, 4).join(', ')}, …`, next, [next + 2, next - 2, s[3] + (s[3] - s[2])], why, 30);
  },
  mental() {
    const v = pick([40, 50, 60, 80, 90]), h = int(2, 5), half = chance(0.5);
    const d = v * h + (half ? v / 2 : 0);
    return num('mental', `A matatu travels at ${v} km/h for ${h}${half ? '½' : ''} hours. How far does it go, in km?`, d, [v * h, v * (h + 1), d + 10, d - 20], `Distance = speed × time = ${d} km.`, 25, pos);
  },
  sudoku: () => sudoku('advanced'),
};

export const MATH = { standard, advanced };

// Five different kinds of question, so no match is all the same thing.
export function mathSet(level, count) {
  return shuffle(Object.values(MATH[level])).slice(0, count).map((make) => make());
}
