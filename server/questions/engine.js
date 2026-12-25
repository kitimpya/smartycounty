// The question engine. It builds hard questions from the tables, with wrong answers that sit close to the right one.
// Every question carries the fact it asks about, so the same fact is not asked again in other words.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { build, int, pick, sample, shuffle, chance, numbersNear } from './kit.js';
import { WORLD, FLAGS, SHAPES } from './world.js';
import { FACTS } from './facts.js';
import { WORDS as OLD_WORDS } from './words.js';
import * as T from './data/tables.js';

const LAND = JSON.parse(readFileSync(new URL('./data/countries.json', import.meta.url), 'utf8')), byCode = new Map(LAND.map((c) => [c.c, c]));
const make = (fact, q) => ({ ...build({ type: 'engine', ...q }), fingerprint: createHash('md5').update(`e:${fact}`).digest('hex') });
const the = (s) => (/^(Philippines|United|Netherlands|Bahamas|Maldives|Comoros|Seychelles|Gambia|Solomon|Marshall|Central African|Dominican Republic|Republic of)/.test(s) ? `the ${s}` : s);
const uniq = (list) => [...new Set(list)];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const n = (x) => x.toLocaleString('en-GB');

// A two-sided table: ask for the answer, or from the answer back to the thing.
function either(kind, table, ask, back, why, seconds = 10) {
  const [a, b] = pick(table), alone = table.filter((r) => r[1] === b).length === 1, turn = back && alone && chance(0.5);
  // The wrong ones look alike: "to do something" beside other actions, and so on.
  const shape = (r) => r[1].startsWith('to ');
  const rest = shuffle(table.filter((r) => r[1] !== b && r[0] !== a)), wrong = uniq([...rest.filter((r) => shape(r) === shape([a, b])), ...rest].map((r) => (turn ? r[0] : r[1])));
  return make(`${kind}:${a}`, { text: turn ? back(b) : ask(a), answer: turn ? a : b, wrong, explanation: why(a, b), seconds });
}
// Winners by year. The wrong ones won in years close by.
function winner(kind, table, ask, why, back) {
  const [y, who] = pick(table), alone = table.filter((r) => r[1] === who).length === 1;
  if (back && alone && chance(0.35)) return make(`${kind}:${y}`, { text: back(who), answer: y, wrong: shuffle(table.map((r) => r[0]).filter((x) => x !== y)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y)).slice(0, 5), explanation: why(y, who) });
  const close = uniq(table.filter((r) => r[1] !== who).sort((a, b) => Math.abs(a[0] - y) - Math.abs(b[0] - y)).map((r) => r[1])).slice(0, 5);
  return make(`${kind}:${y}`, { text: ask(y), answer: who, wrong: shuffle(close), explanation: why(y, who) });
}
// Finals: who won, and who lost.
function final(kind, table, name, both = true) {
  const f = pick(table), lost = both && chance(0.6), right = lost ? f.lost : f.won;
  const teams = uniq(table.flatMap((x) => [x.won, x.lost])).filter((x) => x !== right);
  const wrong = [lost ? f.won : f.lost, ...sample(teams.filter((x) => x !== f.won && x !== f.lost), 3)];
  return make(`${kind}:${f.y}:${lost}`, { text: lost ? `Who lost the ${f.y} ${name} final?` : `Who won the ${f.y} ${name}?`, answer: right, wrong, explanation: `${f.won} beat ${f.lost} in ${f.y}.` });
}
// Four events: which came first, or last?
function order(kind, table) {
  const [, y] = pick(table), near = [...table].sort((a, b) => Math.abs(a[1] - y) - Math.abs(b[1] - y)).slice(0, 12), four = [];
  for (const e of shuffle(near)) if (four.length < 4 && !four.some((x) => x[1] === e[1])) four.push(e);
  if (four.length < 4) return order(kind, table);
  four.sort((a, b) => a[1] - b[1]);
  const last = chance(0.5), right = four[last ? 3 : 0], text = last ? 'Which of these happened last?' : 'Which of these happened first?';
  return make(`${kind}:${last}:${four.map((x) => x[1]).join()}`, { text, answer: right[0], wrong: four.filter((x) => x !== right).map((x) => x[0]), explanation: four.map((x) => `${x[1]}: ${x[0].replace(/\.$/, '')}`).join('. ') + '.', seconds: 18 });
}
const year = (kind, table) => {
  const [e, y] = pick(table), gap = y < 1800 ? 40 : y < 1950 ? 9 : 5;
  return make(`${kind}y:${e}`, { text: `${e}. In which year?`, answer: y, wrong: sample(Array.from({ length: 2 * gap + 1 }, (_, i) => y - gap + i).filter((x) => x !== y && x <= 2026), 3), explanation: `It was in ${y}.` });
};

/* ---------- Football ---------- */
const football = [
  () => final('wc', T.WORLD_CUP, 'World Cup'),
  () => { const f = pick(T.WORLD_CUP); return make(`wchost:${f.y}`, { text: `Which country hosted the ${f.y} men's World Cup?`, answer: f.host, wrong: uniq([...T.WORLD_CUP].sort((a, b) => Math.abs(a.y - f.y) - Math.abs(b.y - f.y)).map((x) => x.host)).filter((x) => x !== f.host).slice(0, 4), explanation: `The ${f.y} World Cup was in ${f.host === 'United States' ? 'the United States' : f.host}.` }); },
  () => winner('boot', T.GOLDEN_BOOT, (y) => `Who was top scorer at the ${y} men's World Cup?`, (y, w) => `${w} was top scorer in ${y}.`, (w) => `At which World Cup was ${w} the top scorer?`),
  () => winner('afcon', T.AFCON, (y) => `Which country won the ${y} Africa Cup of Nations?`, (y, w) => `${w} won the ${y} edition.`),
  () => winner('afconhost', T.AFCON_HOST, (y) => `Which country hosted the ${y} Africa Cup of Nations?`, (y, w) => `${w} hosted the ${y} edition.`),
  () => final('ucl', T.EURO_CUP, 'Champions League'),
  () => final('ucl', T.EURO_CUP, 'Champions League'),
  () => winner('epl', T.EPL, (y) => `Which club won the ${y - 1}-${String(y).slice(2)} Premier League?`, (y, w) => `${w} won it in ${y}.`),
  () => winner('eplboot', T.EPL_BOOT, (y) => `Who was top scorer in the ${y - 1}-${String(y).slice(2)} Premier League?`, (y, w) => `${w} scored the most that season.`),
  () => winner('ballon', T.BALLON, (y) => `Who won the men's Ballon d'Or in ${y}?`, (y, w) => `${w} won it in ${y}.`, (w) => `In which year did ${w} win the Ballon d'Or?`),
  () => { const teams = shuffle(['Gor Mahia', 'Tusker', 'Bandari', 'Shabana']), pts = [int(30, 40)]; const games = int(2, 4), gap = int(1, 3 * games - 1); return make(`table:${pts[0]}:${games}:${gap}`, { text: `${teams[0]} have ${pts[0]} points and ${games} games left. ${teams[1]} have finished on ${pts[0] + gap}. What is the fewest points ${teams[0]} need to go top?`, answer: gap + 1, wrong: numbersNear(gap + 1, [gap, gap + 2, 3 * games], { min: 1 }), explanation: `${pts[0]} + ${gap + 1} = ${pts[0] + gap + 1}, one more than ${pts[0] + gap}.`, seconds: 25 }); },
];

/* ---------- Sports ---------- */
const sports = [
  () => winner('oly', T.OLYMPIC_CITY, (y) => `Which city hosted the ${y} Summer Olympics?`, (y, w) => `The ${y} Games were in ${w}.`, (w) => `In which year did ${w} host the Summer Olympics?`),
  () => winner('f1', T.F1, (y) => `Who was Formula One world champion in ${y}?`, (y, w) => `${w} won the title in ${y}.`, (w) => `In which year was ${w} Formula One world champion?`),
  () => winner('nba', T.NBA, (y) => `Which team won the ${y} NBA Finals?`, (y, w) => `${w} won in ${y}.`),
  () => final('rugby', T.RUGBY, 'Rugby World Cup'),
  () => final('cricket', T.CRICKET, 'men\'s Cricket World Cup'),
  () => winner('sprint', T.SPRINT, (y) => `Who won the men's Olympic 100 metres in ${y}?`, (y, w) => `${w} won it in ${y}.`),
  ...[0, 1, 2].map(() => () => { const g = pick(T.KENYA_GOLD); return make(`gold:${g.y}:${g.event}`, { text: `Which Kenyan won Olympic gold in the ${g.event} in ${g.y}?`, answer: g.who, wrong: shuffle(uniq(T.KENYA_GOLD.filter((x) => x.woman === g.woman && x.who !== g.who).sort((a, b) => (b.event === g.event) - (a.event === g.event) || Math.abs(a.y - g.y) - Math.abs(b.y - g.y)).map((x) => x.who)).slice(0, 5)), explanation: `${g.who} won the ${g.event} in ${g.y}.` }); }),
];

/* ---------- History ---------- */
const history = [
  () => order('ke', T.KENYA_EVENTS), () => order('ke', T.KENYA_EVENTS), () => order('w', T.WORLD_EVENTS),
  () => year('ke', T.KENYA_EVENTS), () => year('w', T.WORLD_EVENTS),
  () => either('leader', T.FIRST_LEADER, (a) => `Who was the first president of ${a}?`, (b) => `${b} was the first president of which country?`, (a, b) => `${b} led ${a} first.`),
  () => either('ruler', T.RULER, (a) => `Which European country ruled ${a} until its independence?`, null, (a, b) => `${a} was ruled by ${b}.`),
  () => { const four = [], pool = shuffle(T.FREEDOM); for (const r of pool) if (four.length < 4 && !four.some((x) => x[1] === r[1])) four.push(r); four.sort((a, b) => a[1] - b[1]); const last = chance(0.5), right = four[last ? 3 : 0]; return make(`free:${last}:${four.map((x) => x[0]).join()}`, { text: `Which of these countries became independent ${last ? 'last' : 'first'}?`, answer: right[0], wrong: four.filter((x) => x !== right).map((x) => x[0]), explanation: four.map((x) => `${x[0]} ${x[1]}`).join(', ') + '.', seconds: 15 }); },
  () => { const [c, y] = pick(T.FREEDOM); return make(`freey:${c}`, { text: `In which year did ${c.replace(/^The /, 'the ')} become independent?`, answer: y, wrong: shuffle([y - 1, y + 1, y - 2, y + 2, y + 3, y - 4]), explanation: `${c} became independent in ${y}.` }); },
];

/* ---------- Technology ---------- */
const technology = [
  () => order('tech', T.TECH_EVENTS), () => order('tech', T.TECH_EVENTS), () => year('tech', T.TECH_EVENTS),
  () => either('lang', T.MAKERS, (a) => `Who created the programming language ${a}?`, (b) => `Which programming language did ${b} create?`, (a, b) => `${b} created ${a}.`),
  () => either('founder', T.FOUNDERS, (a) => `Who founded ${a}?`, (b) => `Which company or site was founded by ${b}?`, (a, b) => `${a} was founded by ${b}.`),
  () => either('port', T.PORTS, (a) => `Which port does ${a} use by default?`, (b) => `Which service uses port ${b} by default?`, (a, b) => `${a} uses port ${b}.`),
  () => { const [a, b] = pick(T.SHORT), words = b.split(' '); const own = T.SHORT.filter((r) => r[0] !== a && r[1].split(' ')[0][0] === words[0][0]).map((r) => r[1]); return make(`short:${a}`, { text: `What does ${a} stand for?`, answer: b, wrong: [...sample(own, 2), ...shuffle(T.SHORT.filter((r) => r[0] !== a && !own.includes(r[1])).map((r) => r[1]))], explanation: `${a} stands for ${b}.` }); },
  () => { const p = int(24, 30), h = 2 ** (32 - p) - 2; return make(`subnet:${p}`, { text: `How many usable hosts are in an IPv4 /${p} network?`, answer: h, wrong: [h + 2, 2 ** (33 - p) - 2, 2 ** (31 - p) - 2 || 1, h + 1], explanation: `2 to the power of ${32 - p}, minus 2, is ${h}.`, seconds: 20 }); },
  () => { const a = int(5, 31), b = int(5, 31), op = pick(['AND', 'OR', 'XOR']), f = { AND: a & b, OR: a | b, XOR: a ^ b }; return make(`bit:${a}:${op}:${b}`, { text: `What is ${a} ${op} ${b}, bit by bit?`, answer: f[op], wrong: numbersNear(f[op], uniq([f.AND, f.OR, f.XOR, a + b]).filter((x) => x !== f[op]), { min: 0 }), explanation: `${a.toString(2)} ${op} ${b.toString(2)} = ${f[op].toString(2)}.`, seconds: 30 }); },
  () => { const a = int(20, 200), b = int(20, 55), r = (a + b).toString(16).toUpperCase(), h = (x) => x.toString(16).toUpperCase(); return make(`hexadd:${a}:${b}`, { text: `In hexadecimal, what is ${h(a)} + ${h(b)}?`, answer: r, wrong: [h(a + b + 1), h(a + b - 1), h(a + b + 16), h(a + b - 16)], explanation: `${a} + ${b} = ${a + b}, which is ${r}.`, seconds: 30 }); },
  () => { const w = pick([1, 2, 4]), m = pick([4, 8, 10, 20, 50]), s = m * w * 8 / 10; return Number.isInteger(m * w * 8 / 10) ? make(`dl:${w}:${m}`, { text: `A ${m * w} MB file downloads at 10 megabits per second. How long does it take?`, answer: `${s} seconds`, wrong: numbersNear(s, [m * w / 10, s * 2, s / 2, s + 8], { min: 1 }).map((x) => `${x} seconds`), explanation: `${m * w} megabytes is ${m * w * 8} megabits, and ${m * w * 8} ÷ 10 = ${s}.`, seconds: 25 }) : technology[0](); },
];

/* ---------- Science ---------- */
const ISO = [['Carbon', 6, [12, 13, 14]], ['Uranium', 92, [235, 238]], ['Iodine', 53, [127, 131]], ['Cobalt', 27, [59, 60]], ['Chlorine', 17, [35, 37]], ['Oxygen', 8, [16, 18]], ['Lead', 82, [206, 208]], ['Iron', 26, [54, 56]], ['Potassium', 19, [39, 40]], ['Copper', 29, [63, 65]]];
const science = [
  () => order('sci', T.SCIENCE_EVENTS), () => year('sci', T.SCIENCE_EVENTS),
  () => either('finder', T.FINDERS, (a) => `Who is credited with this: ${a[0].toLowerCase() === a[0] ? a : a.replace(/^(The|How) /, (x) => x.toLowerCase())}?`, (b) => `What is ${b} best known for?`, (a, b) => `${a}: ${b}.`),
  () => either('unit', T.UNITS, (a) => `What is the SI unit of ${a}?`, (b) => `What is measured in units called ${b.toLowerCase()}?`, (a, b) => `The SI unit of ${a} is the ${b.toLowerCase()}.`),
  () => either('study', T.STUDY, (a) => `What is the study of ${a} called?`, (b) => `What does ${b.toLowerCase()} study?`, (a, b) => `${b} is the study of ${a}.`),
  () => either('lack', T.LACK, (a) => `Lack of what causes ${a}?`, null, (a, b) => `${cap(a)} comes from too little ${b.toLowerCase().replace('vitamin ', 'vitamin ')}.`),
  () => { const [e, z, list] = pick(ISO), a = pick(list); return make(`iso:${e}:${a}`, { text: `${e} has atomic number ${z}. How many neutrons are in ${e.toLowerCase()}-${a}?`, answer: a - z, wrong: numbersNear(a - z, [z, a, a - z + 1, a - z - 1], { min: 1 }), explanation: `${a} − ${z} = ${a - z}.`, seconds: 20 }); },
  () => { const h = pick([2, 3, 5, 6, 8, 10, 12]), k = int(2, 4), m = pick([80, 160, 240, 320, 400, 640]); return make(`half:${h}:${k}:${m}`, { text: `A sample of ${m} g has a half-life of ${h} days. How much is left after ${h * k} days?`, answer: `${m / 2 ** k} g`, wrong: uniq([m / 2 ** (k - 1), m / 2 ** (k + 1), m / k, m / (2 * k), m - h * k]).filter((x) => Number.isInteger(x) && x !== m / 2 ** k).map((x) => `${x} g`).concat([`${m / 2 ** k + 5} g`, `${m / 2 ** k + 10} g`, `${m / 2 ** k + 15} g`]), explanation: `That is ${k} half-lives: halve ${m} ${k} times.`, seconds: 30 }); },
  () => { const m = int(2, 12) * 2, v = int(2, 9), e = m * v * v / 2; return make(`ke:${m}:${v}`, { text: `What is the kinetic energy of a ${m} kg object moving at ${v} m/s?`, answer: `${e} J`, wrong: numbersNear(e, [m * v, m * v * v, m * v / 2, e + m], { min: 1 }).map((x) => `${x} J`), explanation: `Half × ${m} × ${v}² = ${e} J.`, seconds: 30 }); },
  () => { const d = pick([2, 3, 4, 5, 8]), v = int(3, 20); return make(`dens:${d}:${v}`, { text: `A block has a mass of ${d * v} g and a volume of ${v} cm³. What is its density?`, answer: `${d} g/cm³`, wrong: numbersNear(d, [d + 1, d * 2, v], { min: 1 }).map((x) => `${x} g/cm³`), explanation: `Density = mass ÷ volume = ${d * v} ÷ ${v}.`, seconds: 20 }); },
  () => { const size = chance(0.5), list = size ? T.PLANET_SIZE : T.PLANET_ORDER, i = int(1, 6); return make(`planet:${size}:${i}`, { text: size ? `Which is the ${['', '2nd', '3rd', '4th', '5th', '6th', '7th'][i]} largest planet in the Solar System?` : `Which planet comes straight after ${list[i - 1]} going out from the Sun?`, answer: list[i], wrong: sample(list.filter((p, j) => j !== i && (size || j !== i - 1)).sort((a, b) => Math.abs(list.indexOf(a) - i) - Math.abs(list.indexOf(b) - i)).slice(0, 4), 4), explanation: `The order is ${list.join(', ')}.` }); },
  () => { const c = pick([25, 30, 35, 40, 45, 60, 80, 100, -10, -40, 5, 15]); return make(`temp:${c}`, { text: `What is ${c} °C in degrees Fahrenheit?`, answer: `${c * 9 / 5 + 32} °F`, wrong: numbersNear(c * 9 / 5 + 32, [c * 2 + 32, c * 9 / 5, c + 32]).map((x) => `${x} °F`), explanation: 'Multiply by 9, divide by 5, then add 32.', seconds: 25 }); },
];

/* ---------- Geography ---------- */
const known = LAND.filter((c) => c.a > 9000 && c.cap && c.c !== 'GQ' && c.c !== 'IL');
const alike = (c, list = known) => { const same = shuffle(list.filter((o) => o !== c && o.s === c.s)), region = shuffle(list.filter((o) => o !== c && o.s !== c.s && o.r === c.r)); return [...same, ...region, ...shuffle(list.filter((o) => o !== c && o.r !== c.r))]; };
const bordered = LAND.filter((c) => c.b?.length >= 2);
const geography = [
  () => { const c = pick(bordered.filter((x) => x.b.length >= 3)), nb = c.b.map((b) => byCode.get(b)), odd = pick(alike(c, LAND.filter((x) => x.b && !c.b.includes(x.c) && x.a > 5000)).slice(0, 6)); return make(`notborder:${c.c}`, { text: `Which of these does NOT share a land border with ${the(c.n)}?`, answer: odd.n, wrong: sample(nb, 3).map((x) => x.n), explanation: `${the(c.n)} borders ${nb.map((x) => x.n).join(', ')}.`, seconds: 15 }); },
  () => { const c = pick(bordered), right = byCode.get(pick(c.b)), others = alike(c, LAND.filter((x) => !c.b.includes(x.c) && x.c !== c.c && x.a > 5000)).slice(0, 7); return make(`border:${c.c}:${right.c}`, { text: `Which of these countries shares a land border with ${the(c.n)}?`, answer: right.n, wrong: shuffle(others.map((x) => x.n)), explanation: `${the(c.n)} borders ${c.b.map((b) => byCode.get(b).n).join(', ')}.`, seconds: 12 }); },
  () => { const c = pick(bordered.filter((x) => x.a > 5000 && !['ZA', 'FR', 'ES', 'GB', 'NL', 'DK'].includes(x.c))); return make(`count:${c.c}`, { text: `How many countries share a land border with ${the(c.n)}?`, answer: c.b.length, wrong: numbersNear(c.b.length, [c.b.length + 1, c.b.length - 1, c.b.length + 2], { min: 1 }), explanation: `${c.b.map((b) => byCode.get(b).n).join(', ')}.`, seconds: 15 }); },
  () => { const c = pick(known), four = [c]; for (const o of alike(c)) if (four.length < 4 && four.every((x) => Math.max(x.a, o.a) / Math.min(x.a, o.a) > 1.15)) four.push(o); if (four.length < 4) return geography[1](); four.sort((a, b) => b.a - a.a); const big = chance(0.6), right = four[big ? 0 : 3]; return make(`area:${big}:${four.map((x) => x.c).join()}`, { text: `Which of these countries is the ${big ? 'largest' : 'smallest'} by area?`, answer: right.n, wrong: four.filter((x) => x !== right).map((x) => x.n), explanation: `From largest: ${four.map((x) => x.n).join(', ')}.`, seconds: 12 }); },
  () => { const right = pick(known.filter((c) => c.l && c.r !== 'Oceania')), wrong = alike(right, known.filter((c) => !c.l)).slice(0, 6); return make(`dry:${right.c}`, { text: 'Which of these countries has no coast?', answer: right.n, wrong: shuffle(wrong.map((x) => x.n)), explanation: `${the(right.n)} is landlocked.`, seconds: 12 }); },
  () => either('money', T.MONEY, (a) => `What is the currency of ${a.replace(/^The /, 'the ')}?`, (b) => `Which country uses the ${b}?`, (a, b) => `${a} uses the ${b}.`),
  ...[0, 1].map(() => () => { const four = []; for (const r of shuffle(T.PEOPLE)) if (four.length < 4 && four.every((x) => Math.max(x[1], r[1]) / Math.min(x[1], r[1]) > 1.2)) four.push(r); four.sort((a, b) => b[1] - a[1]); const most = chance(0.5), right = four[most ? 0 : 3]; return make(`people:${most}:${four.map((x) => x[0]).join()}`, { text: `Which of these counties had the ${most ? 'most' : 'fewest'} people in the 2019 census?`, answer: right[0], wrong: four.filter((x) => x !== right).map((x) => x[0]), explanation: four.map((x) => `${x[0]} ${n(x[1])}`).join(', ') + '.', seconds: 12 }); }),
];

/* ---------- Capitals ---------- */
const gives = (c) => c.cap.includes(c.n.split(' ')[0]) || c.n.includes(c.cap);
const seats = LAND.filter((c) => c.cap && !gives(c) && !['GQ', 'IL', 'BO', 'LK', 'SZ', 'NL', 'MY', 'KP', 'ID', 'VA', 'BI', 'ZA'].includes(c.c));
const capitals = [
  () => { const c = pick(seats); return make(`cap:${c.c}`, { text: `What is the capital city of ${the(c.n)}?`, answer: c.cap, wrong: alike(c, seats).slice(0, 6).map((o) => o.cap), explanation: `${c.cap} is the capital of ${the(c.n)}.` }); },
  () => { const c = pick(seats); return make(`cap:${c.c}`, { text: `${c.cap} is the capital city of which country?`, answer: c.n, wrong: alike(c, seats).slice(0, 6).map((o) => o.n), explanation: `${c.cap} is the capital of ${the(c.n)}.` }); },
  ...[0, 1].map(() => () => { const [c, [right, ...wrong]] = pick(T.TRAPS); return make(`trap:${c}`, { text: `Which of these cities is the capital of ${the(c)}?`, answer: right, wrong, explanation: `${right} is the capital, not ${wrong[0]}.` }); }),
  () => { const [c, [, ...others]] = pick(T.TRAPS), odd = pick(others.slice(0, 2)), real = alike(LAND.find((x) => x.n === c) ?? seats[0], seats).slice(0, 5); return make(`notcap:${c}`, { text: 'Which of these is NOT a capital city?', answer: odd, wrong: shuffle(real.map((x) => x.cap)), explanation: `${odd} is in ${c}, but it is not the capital.` }); },
];

/* ---------- Flags and shapes: the hard version offers neighbours and look-alikes ---------- */
const TWINS = ['IE CI IT', 'ML GN SN CM', 'AU NZ FJ', 'NO IS DK', 'SE FI DK', 'NL LU FR', 'RU SI SK', 'CO EC VE', 'HN SV NI GT', 'YE SY IQ EG', 'AT LV PE', 'EE BW', 'GA SL', 'TR TN DZ', 'KE MW SS', 'GH BO ET', 'NE IN', 'PY HR', 'HU BG TJ', 'KW JO AE', 'UY AR', 'CU PR', 'MZ ZW ZM', 'PK DZ MR', 'QA BH', 'BE DE', 'LR US MY', 'TZ NA', 'BD JP PW', 'RO MD AD', 'VN CN', 'LA TH CR', 'GB AU'].map((x) => x.split(' '));
const pictured = (kind, pool, warm) => () => {
  const q = pick(warm ? WORLD[`${kind}s`].standard : [...WORLD[`${kind}s`].advanced, ...WORLD[`${kind}s`].advanced, ...WORLD[`${kind}s`].standard])(), right = q.options[q.correctIndex], c = LAND.find((x) => x.n === right);
  if (!c) return { ...q, fingerprint: q.fingerprint };
  const inPool = LAND.filter((x) => pool.includes(x.c)), twins = kind === 'flag' ? shuffle(TWINS.filter((t) => t.includes(c.c)).flat().filter((x) => x !== c.c).map((x) => byCode.get(x)).filter(Boolean)) : [];
  return make(`${kind}:${c.c}`, { text: q.text, payload: q.payload, answer: right, wrong: uniq([...twins, ...alike(c, inPool)].map((x) => x.n)).slice(0, 5).slice(0, 3 + (twins.length > 3)), explanation: q.explanation });
};
const pools = { flag: [...FLAGS.known, ...FLAGS.lesser], shape: [...SHAPES.known, ...SHAPES.lesser] };
const flags = [pictured('flag', [...FLAGS.known, ...FLAGS.lesser])], shapes = [pictured('shape', [...SHAPES.known, ...SHAPES.lesser])];

/* ---------- General ---------- */
const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const roman = (x) => ROMAN.reduce(([s, r], [v, l]) => { while (r >= v) { s += l; r -= v; } return [s, r]; }, ['', x])[0];
const general = [
  () => either('book', T.BOOKS, (a) => `Who wrote "${a}"?`, (b) => `Which of these books did ${b} write?`, (a, b) => `${b} wrote "${a}".`),
  () => either('book', T.BOOKS, (a) => `Who wrote "${a}"?`, null, (a, b) => `${b} wrote "${a}".`),
  () => either('art', T.ART, (a) => `Who made the famous work "${a}"?`, (b) => `Which of these works is by ${b}?`, (a, b) => `"${a}" is by ${b}.`),
  ...[0, 1, 2].map(() => () => either('word', T.WORDS, (a) => `What does "${a}" mean?`, (b) => `Which word means "${b}"?`, (a, b) => `${cap(a)}: ${b}.`)),
  () => either('sw', T.SWAHILI, (a) => `What is "${a}" in English?`, (b) => `What is the Kiswahili word for "${b}"?`, (a, b) => `${cap(a)} means ${b}.`),
  () => { const x = int(44, 2049), r = roman(x); return r.length > 9 ? general[3]() : make(`roman:${x}`, { text: `What number is ${r} in Roman numerals?`, answer: n(x), wrong: numbersNear(x, [x + 10, x - 10, x + 50, x - 40, x + 100], { min: 1 }).map(n), explanation: `${r} is ${n(x)}.`, seconds: 20 }); },
  () => order('ke', T.KENYA_EVENTS), () => order('w', T.WORLD_EVENTS),
];

/* ---------- Just for laughs: riddles with numbers, and odd true facts ---------- */
const NAMES = ['Akinyi', 'Wanjiku', 'Otieno', 'Kiprono', 'Mutua', 'Halima', 'Barasa', 'Njeri', 'Chebet', 'Omondi'], DAYS = 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' ');
const funny = [
  () => either('group', T.GROUPS, (a) => `What is a group of ${a} called?`, (b) => `Which animals come in ${b}?`, (a, b) => `It really is ${b} of ${a}.`),
  () => either('group', T.GROUPS, (a) => `What is a group of ${a} called?`, null, (a, b) => `It really is ${b} of ${a}.`),
  () => either('fear', T.FEARS, (a) => `What is someone with ${a} afraid of?`, (b) => `What is the fear of ${b} called?`, (a, b) => `${cap(a)} is the fear of ${b}.`),
  () => either('baby', T.BABIES, (a) => `What is a baby ${a} called?`, null, (a, b) => `A baby ${a} is a ${b}.`),
  () => { const h = int(3, 12), g = int(3, 12); return make(`legs:${h}:${g}`, { text: `A farm has only chickens and goats: ${h + g} heads and ${2 * h + 4 * g} legs. How many goats?`, answer: g, wrong: numbersNear(g, [h, g + 1, g - 1, g + 2], { min: 1 }), explanation: `If all were chickens there would be ${2 * (h + g)} legs. The extra ${2 * g} legs make ${g} goats.`, seconds: 30 }); },
  () => { const a = pick(NAMES), b = int(2, 6), s = int(2, 5); return make(`sib:${b}:${s}`, { text: `${pick(['Akinyi', 'Wanjiku', 'Halima', 'Njeri', 'Chebet'])} has ${b} brothers and ${s} sisters. How many sisters does each brother have?`, answer: s + 1, wrong: numbersNear(s + 1, [s, b, b - 1, s + 2], { min: 1 }), explanation: 'Do not forget to count her too.', seconds: 15 }); },
  () => { const d = int(0, 6), k = int(3, 16) * 7 + int(1, 6); return make(`day:${d}:${k}`, { text: `Today is ${DAYS[d]}. What day will it be in ${k} days?`, answer: DAYS[(d + k) % 7], wrong: shuffle([1, 2, 5, 6]).map((x) => DAYS[(d + k + x) % 7]), explanation: `${k} days is ${Math.floor(k / 7)} weeks and ${k % 7} days.`, seconds: 25 }); },
  () => { let now, t; do { now = int(4, 14); t = int(1, 7); } while (now * t < 18 || now * t > 40); const later = now * (t - 1); return make(`age:${now}:${t}`, { text: `${pick(NAMES)} is ${now}. Mum is ${t + 1} times as old. How old will Mum be when the child is ${now + 10}?`, answer: now * (t + 1) + 10, wrong: numbersNear(now * (t + 1) + 10, [(now + 10) * (t + 1), now * (t + 1), later + 20], { min: 1 }), explanation: `Mum is ${now * (t + 1)} now, and 10 years pass for both.`, seconds: 25 }); },
  () => { const k = int(3, 9), price = int(2, 9) * 10; return make(`ride:${k}:${price}`, { text: `A tout says "${k} for the price of ${k - 1}". One seat is KSh ${price}. How much do ${k * 2} people pay?`, answer: `KSh ${2 * (k - 1) * price}`, wrong: numbersNear(2 * (k - 1) * price, [2 * k * price, (2 * k - 1) * price, k * price], { min: 10 }).map((x) => `KSh ${x}`), explanation: `${2 * k} people pay for ${2 * (k - 1)} seats.`, seconds: 25 }); },
  () => { const w = pick('MISSISSIPPI,BOOKKEEPER,MURANGA COUNTY,KAKAMEGA FOREST,HARAMBEE STARS,ADDIS ABABA,MASAI MARA RESERVE,ELGEYO MARAKWET,PINEAPPLE PIZZA'.split(',')), l = pick([...new Set(w.replace(/ /g, ''))].filter((x) => w.split(x).length > 2)), c = w.split(l).length - 1; return make(`letter:${w}:${l}`, { text: `Quick: how many times does the letter ${l} appear in ${w}?`, answer: c, wrong: numbersNear(c, [c + 1, c - 1, c + 2], { min: 1 }), explanation: `Count again: it is ${c}.`, seconds: 12 }); },
];

/* ---------- Mathematics ---------- */
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const calc = (fact, text, a, near, explanation, seconds, unit = (x) => n(x)) => make(fact, { text, answer: unit(a), wrong: numbersNear(a, near.filter(Number.isInteger), { min: 0 }).map(unit), explanation, seconds });
const math = [
  () => { const p = pick([10, 20, 25, 50]), base = int(2, 12) * 400, up = base * (100 + p) / 100, r = up * (100 - p) / 100; return calc(`updown:${p}:${base}`, `A price of KSh ${n(base)} goes up ${p}%, then down ${p}%. What is it now?`, r, [base, up, base - p, r + 100], `KSh ${n(base)} becomes ${n(up)}, then ${n(r)}.`, 30, (x) => `KSh ${n(x)}`); },
  () => { const k = int(3, 5), m = int(8, 30), list = Array.from({ length: k - 1 }, () => m + int(-6, 6)), last = m * k - list.reduce((a, b) => a + b, 0); return last < 1 ? math[0]() : calc(`avg:${list}:${m}`, `The average of ${k} numbers is ${m}. ${k - 1} of them are ${list.join(', ')}. What is the other one?`, last, [m, last + k, last - k, last + 1], `${k} × ${m} = ${m * k}, minus ${list.join(' and ')} is ${last}.`, 30); },
  () => { const a = int(2, 5), b = int(a + 1, 9), g = gcd(a, b), u = int(2, 9) * 50; return g > 1 ? math[1]() : calc(`ratio:${a}:${b}:${u}`, `KSh ${n(u * (a + b))} is shared in the ratio ${a} : ${b}. How much is the larger share?`, u * b, [u * a, u * (a + b) / 2, u * b + u, u * b - u], `One part is ${u}, so ${b} parts are ${n(u * b)}.`, 30, (x) => `KSh ${n(x)}`); },
  () => { const [x, y] = pick([[3, 6], [4, 12], [6, 12], [10, 15], [12, 6], [20, 30], [20, 5], [6, 30]]), r = x * y / (x + y); return calc(`work:${x}:${y}`, `One tap fills a tank in ${x} hours, another in ${y} hours. How long do both take together?`, r, [(x + y) / 2, x + y, Math.abs(x - y), r + 1], `In one hour they fill 1/${x} + 1/${y} = 1/${r} of it.`, 30, (h) => `${h} hours`); },
  () => { const g = int(3, 12), a = int(2, 7), b = int(a + 1, 9); return gcd(a, b) > 1 ? math[2]() : chance(0.5) ? calc(`hcf:${g * a}:${g * b}`, `What is the highest common factor of ${g * a} and ${g * b}?`, g, [g * 2, 1, Math.max(2, g / 2), g + 1], `${g * a} = ${g} × ${a} and ${g * b} = ${g} × ${b}.`, 30) : calc(`lcm:${g * a}:${g * b}`, `What is the lowest common multiple of ${g * a} and ${g * b}?`, g * a * b, [g * a * g * b, g * a * b / 2, g * a * b + g * a], `${g * a * b} is the first number both divide into.`, 30); },
  () => { const s = int(5, 12); return calc(`poly:${s}`, `What do the angles inside a ${s}-sided shape add up to?`, (s - 2) * 180, [s * 180, (s - 1) * 180, (s - 3) * 180], `(${s} − 2) × 180° = ${(s - 2) * 180}°.`, 25, (x) => `${n(x)}°`); },
  () => { const [a, b, c] = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]), k = int(1, 4); return calc(`pyth:${a}:${k}`, `A right-angled triangle has short sides of ${a * k} cm and ${b * k} cm. How long is the longest side?`, c * k, [(a + b) * k, c * k + 1, c * k - 1, b * k + 2], `${a * k}² + ${b * k}² = ${c * k}².`, 30, (x) => `${x} cm`); },
  () => { const r = int(2, 6), b = int(2, 6), t = r + b, g = gcd(r * (r - 1), t * (t - 1)), f = (x, y) => { const d = gcd(x, y); return `${x / d}/${y / d}`; }; return g === t * (t - 1) ? math[0]() : make(`prob:${r}:${b}`, { text: `A bag has ${r} red and ${b} blue balls. You take two without looking. What is the chance both are red?`, answer: f(r * (r - 1), t * (t - 1)), wrong: uniq([f(r * r, t * t), f(r, t), f(b * (b - 1), t * (t - 1)), f(r - 1, t - 1), f(r * b, t * (t - 1))]), explanation: `${r}/${t} × ${r - 1}/${t - 1} = ${f(r * (r - 1), t * (t - 1))}.`, seconds: 30 }); },
  () => { const b = int(2, 9), e = b < 4 ? int(4, 7) : b < 6 ? int(3, 4) : 3; return calc(`pow:${b}:${e}`, `What is ${b} to the power of ${e}?`, b ** e, [b * e, b ** (e - 1), b ** e + b, b ** e - b], `${Array(e).fill(b).join(' × ')} = ${n(b ** e)}.`, 25); },
  () => { const v1 = pick([30, 45, 60]), v2 = v1 * 2, r = 2 * v1 * v2 / (v1 + v2); return calc(`trip:${v1}:${v2}`, `You drive to town at ${v1} km/h and back at ${v2} km/h. What is your average speed for the whole trip?`, r, [(v1 + v2) / 2, r + 5, r - 5, v2 - 10], 'The slow half takes twice as long, so the average is nearer the slow speed.', 30, (x) => `${x} km/h`); },
  () => { const s = int(12, 40), k = int(2, 9); return calc(`consec:${s}:${k}`, `Three numbers in a row add up to ${3 * s}. What is the largest?`, s + 1, [s, s - 1, s + 2], `They are ${s - 1}, ${s} and ${s + 1}.`, 25); },
];

// Older makers that are hard enough to keep, one question in six.
const more = { general: OLD_WORDS.advanced.slice(2, 4), football: FACTS.football.advanced.slice(0, 2), geography: [FACTS.geography.standard[1], FACTS.geography.advanced[1]], science: FACTS.science.advanced.slice(1), technology: FACTS.technology.advanced };
// Warm-ups for the categories that are made up as they go.
export const WARM = { flags: [pictured('flag', pools.flag, true)], shapes: [pictured('shape', pools.shape, true)], capitals: [capitals[2]] };

export const ENGINE = { general, math, technology, science, geography, football, sports, history, funny, flags, shapes, capitals };
// A question whose fact the players have not met. `long` is everything they saw lately, `short` their last ten matches.
// A small table can run out of new facts, but nothing from the last ten matches comes back.
export function fresh(category, long, short = long, list = ENGINE[category]) {
  let q = null;
  for (let i = 0; i < 400; i++) {
    let next;
    try { next = pick(list === ENGINE[category] && more[category] && chance(0.17) ? more[category] : list)(); } catch (e) { console.error('question engine:', category, e.message); continue; }
    if (!(i < 80 ? long : short).has(next.fingerprint)) return next;
    q ??= next;
  }
  return q;
}
