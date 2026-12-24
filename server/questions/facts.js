// Questions built from reference data or calculated, so the answer is always checkable.
import { countries, continents } from 'countries-list';
import { build, int, pick, sample, shuffle, chance, numbersNear } from './kit.js';
import { COUNTIES } from '../../shared/counties.js';
import { WORLD } from './world.js';

/* ---------- Geography ---------- */
// Countries with one undisputed capital. The first list is the better-known half.
const KNOWN = 'KE UG RW ET SO EG NG GH ZM ZW SN MA DZ TN AO CM ML SD SS LR SL CD NA BW MZ MG FR DE IT ES PT GB IE SE NO DK FI GR AT BE PL HU RU UA CN JP IN PK TH VN PH SA AE QA IR IQ US CA MX CU JM BR AR PE CO CL VE AU NZ'.split(' ');
const LESSER = 'BF NE TD GN GW GM TG GA CG CF DJ ER MW LS MR CV KM ST SC MU BG RO RS HR SI SK CZ EE LV LT IS LU MT AL MK BA MD BY CY AM AZ GE UZ TM KG TJ MN NP BT BD MM LA KH BN OM YE KW BH JO SY LB AF UY PY EC GY SR PA CR NI HN GT SV BZ HT DO BS BB TT FJ PG WS TO VU SB'.split(' ');
const row = (code) => ({ code, ...countries[code] });
const known = KNOWN.map(row), lesser = LESSER.map(row), all = [...known, ...lesser];
const ONE_CONTINENT = all.filter((c) => !['RU', 'EG', 'CY', 'AM', 'AZ', 'GE', 'PA'].includes(c.code));
const HQ = { Kwale: 'Kwale', 'Tana River': 'Hola', Embu: 'Embu', Makueni: 'Wote', Nyandarua: 'Ol Kalou', Turkana: 'Lodwar', 'West Pokot': 'Kapenguria', Samburu: 'Maralal', 'Trans Nzoia': 'Kitale', 'Uasin Gishu': 'Eldoret', 'Elgeyo Marakwet': 'Iten', Nandi: 'Kapsabet', Baringo: 'Kabarnet', Vihiga: 'Mbale' };
const ASKABLE_HQ = Object.entries(HQ).filter(([c, t]) => c !== t);

const givesItAway = (c) => c.capital.includes(c.name.split(' ')[0]) || c.name.includes(c.capital);

function capital(pool) {
  const c = pick(pool.filter((o) => !givesItAway(o)));
  const wrong = sample(all.filter((o) => o.continent === c.continent && o.code !== c.code), 3).map((o) => o.capital);
  return build({ type: 'capital', text: `What is the capital city of ${c.name}?`, answer: c.capital, wrong, explanation: `${c.capital} is the capital of ${c.name}.` });
}
function countryOfCapital(pool) {
  const c = pick(pool.filter((o) => !givesItAway(o)));
  const wrong = sample(all.filter((o) => o.continent === c.continent && o.code !== c.code), 3).map((o) => o.name);
  return build({ type: 'capital', text: `${c.capital} is the capital city of which country?`, answer: c.name, wrong, explanation: `${c.capital} is the capital of ${c.name}.` });
}
function continent(pool) {
  const c = pick(ONE_CONTINENT.filter((o) => pool.includes(o)));
  const answer = continents[c.continent];
  return build({ type: 'continent', text: `${c.name} is on which continent?`, answer, wrong: shuffle(Object.values(continents).filter((n) => n !== answer && n !== 'Antarctica')), explanation: `${c.name} is in ${answer}.` });
}
function countyTown() {
  const [county, town] = pick(ASKABLE_HQ);
  const others = ASKABLE_HQ.filter(([c]) => c !== county);
  return chance(0.5)
    ? build({ type: 'county', text: `Which town is the headquarters of ${county} County?`, answer: town, wrong: sample(others, 3).map((o) => o[1]), explanation: `${town} is the headquarters of ${county} County.` })
    : build({ type: 'county', text: `${town} is the headquarters of which county?`, answer: county, wrong: sample(others, 3).map((o) => o[0]), explanation: `${town} is in ${county} County.` });
}
function countyCode() {
  const c = pick(COUNTIES);
  return build({ type: 'county', text: `Which county has the official code ${c.code}?`, answer: c.name, wrong: sample(COUNTIES.filter((o) => o.id !== c.id), 3).map((o) => o.name), explanation: `${c.name} is county ${c.code}.` });
}

/* ---------- Science ---------- */
const ELEMENTS = 'H Hydrogen 1,He Helium 2,Li Lithium 3,C Carbon 6,N Nitrogen 7,O Oxygen 8,F Fluorine 9,Ne Neon 10,Na Sodium 11,Mg Magnesium 12,Al Aluminium 13,Si Silicon 14,P Phosphorus 15,S Sulphur 16,Cl Chlorine 17,Ar Argon 18,K Potassium 19,Ca Calcium 20,Ti Titanium 22,Cr Chromium 24,Mn Manganese 25,Fe Iron 26,Co Cobalt 27,Ni Nickel 28,Cu Copper 29,Zn Zinc 30,Br Bromine 35,Ag Silver 47,Sn Tin 50,I Iodine 53,Ba Barium 56,W Tungsten 74,Pt Platinum 78,Au Gold 79,Hg Mercury 80,Pb Lead 82,Rn Radon 86,U Uranium 92'
  .split(',').map((s) => { const [symbol, name, n] = s.split(' '); return { symbol, name, n: +n }; });
const COMMON = ELEMENTS.filter((e) => 'H He C N O Na Mg Al Cl K Ca Fe Cu Zn Ag Au'.split(' ').includes(e.symbol));

function elementSymbol(pool) {
  const e = pick(pool);
  const same = ELEMENTS.filter((o) => o !== e);
  const close = same.filter((o) => o.symbol[0] === e.name[0].toUpperCase() || o.symbol[0] === e.symbol[0]);
  return build({ type: 'element', text: `What is the chemical symbol for ${e.name.toLowerCase()}?`, answer: e.symbol, wrong: [...sample(close, 2), ...shuffle(same)].map((o) => o.symbol), explanation: `${e.name} has the symbol ${e.symbol}.` });
}
function elementName(pool) {
  const e = pick(pool);
  return build({ type: 'element', text: `Which element has the symbol ${e.symbol}?`, answer: e.name, wrong: shuffle(ELEMENTS.filter((o) => o !== e)).map((o) => o.name), explanation: `${e.symbol} is ${e.name.toLowerCase()}.` });
}
function atomicNumber() {
  const e = pick(ELEMENTS);
  return build({ type: 'element', text: `What is the atomic number of ${e.name.toLowerCase()}?`, answer: e.n, wrong: numbersNear(e.n, [e.n + 1, e.n - 1, e.n + 8], { min: 1 }), explanation: `An atom of ${e.name.toLowerCase()} has ${e.n} proton${e.n > 1 ? 's' : ''}.` });
}
const unit = (type, text, n, u, extra, explanation, seconds) =>
  build({ type, text, answer: `${n} ${u}`, wrong: numbersNear(n, extra, { min: 1 }).map((x) => `${x} ${u}`), explanation, seconds });
function speed() {
  const t = int(2, 10), v = int(2, 15);
  return unit('physics', `A runner covers ${t * v} metres in ${t} seconds. What is the average speed?`, v, 'm/s', [v * 2, v + t, t], 'Speed = distance ÷ time.', 20);
}
function force() {
  const m = int(2, 15), a = int(2, 9);
  return unit('physics', `What force gives a ${m} kg mass an acceleration of ${a} m/s²?`, m * a, 'N', [m + a, m * a + a, m * a - m], 'Force = mass × acceleration.', 25);
}
function ohm() {
  const i = int(2, 9), r = int(3, 20);
  return chance(0.5)
    ? unit('physics', `A current of ${i} A flows through a ${r} Ω resistor. What is the voltage?`, i * r, 'V', [i + r, i * r + i, i * r - r], 'Voltage = current × resistance.', 25)
    : unit('physics', `A supply of ${i * r} V drives ${i} A through a resistor. What is its resistance?`, r, 'Ω', [r + 2, i * r - i, r * 2], 'Resistance = voltage ÷ current.', 25);
}

/* ---------- Technology ---------- */
function binaryToDecimal(level) {
  const n = level === 'standard' ? int(4, 15) : int(33, 200);
  return build({ type: 'binary', text: `What is the binary number ${n.toString(2)} in decimal?`, answer: n, wrong: numbersNear(n, [n + 1, n - 1, n + 2, n * 2], { min: 1 }), explanation: `Add the place values: ${[...n.toString(2)].map((b, i, a) => (b === '1' ? 2 ** (a.length - 1 - i) : 0)).filter(Boolean).join(' + ')} = ${n}.`, seconds: level === 'standard' ? 20 : 30 });
}
function decimalToBinary() {
  const n = int(9, 31);
  return build({ type: 'binary', text: `What is ${n} in binary?`, answer: n.toString(2), wrong: numbersNear(n, [n + 1, n - 1, n ^ 2, n ^ 4], { min: 8 }).map((x) => x.toString(2)), explanation: `${n} = ${n.toString(2)} in base two.`, seconds: 30 });
}
function hex() {
  const n = int(17, 255), h = n.toString(16).toUpperCase();
  return build({ type: 'hex', text: `What is the hexadecimal number ${h} in decimal?`, answer: n, wrong: numbersNear(n, [n + 16, n - 16, n + 10], { min: 1 }), explanation: `${parseInt(h[0], 16)} × 16 + ${parseInt(h[1], 16)} = ${n}.`, seconds: 30 });
}
function trace(level) {
  const a = int(2, 9), b = int(2, 5), c = int(1, 9);
  if (level === 'standard') {
    const r = a * b + c;
    return build({ type: 'code', text: `x = ${a}, then x = x * ${b}, then x = x + ${c}. What is x now?`, answer: r, wrong: numbersNear(r, [a * (b + c), a + b + c, a * b], { min: 0 }), explanation: `${a} × ${b} = ${a * b}, plus ${c} is ${r}.`, seconds: 20 });
  }
  const n = int(3, 5);
  let r = a;
  for (let i = 1; i <= n; i++) r += i * b;
  return build({ type: 'code', text: `x starts at ${a}. A loop runs with i = 1 to ${n} and does x = x + i * ${b}. What is x at the end?`, answer: r, wrong: numbersNear(r, [a + n * b, r - b, r + b], { min: 0 }), explanation: `It adds ${Array.from({ length: n }, (_, i) => (i + 1) * b).join(' + ')} to ${a}.`, seconds: 30 });
}
function modulo() {
  const b = int(3, 12), a = int(20, 99), r = a % b;
  return build({ type: 'code', text: `In most programming languages, what does ${a} % ${b} give?`, answer: r, wrong: numbersNear(r, [Math.floor(a / b), r + 1, b - r], { min: 0 }), explanation: `${a} ÷ ${b} leaves a remainder of ${r}.`, seconds: 25 });
}

/* ---------- Football ---------- */
const NICKNAMES = { known: 'Kenya:Harambee Stars,Nigeria:Super Eagles,Ghana:Black Stars,South Africa:Bafana Bafana,Cameroon:Indomitable Lions,Egypt:The Pharaohs,Morocco:Atlas Lions,Uganda:The Cranes,Tanzania:Taifa Stars,Senegal:Lions of Teranga,Ivory Coast:The Elephants,Zambia:Chipolopolo', lesser: 'Rwanda:Amavubi,Tunisia:Carthage Eagles,Algeria:The Fennecs,Burkina Faso:The Stallions,Mali:The Eagles,Mozambique:The Mambas,Gabon:The Panthers,Cape Verde:Blue Sharks,DR Congo:The Leopards,Guinea-Bissau:Djurtus,Gambia:The Scorpions,Angola:Palancas Negras' };
const HOMES = { known: 'Liverpool:Anfield,Manchester United:Old Trafford,Chelsea:Stamford Bridge,Arsenal:Emirates Stadium,Manchester City:Etihad Stadium,Real Madrid:Santiago Bernabéu,Barcelona:Camp Nou,Bayern Munich:Allianz Arena,Paris Saint-Germain:Parc des Princes,Tottenham Hotspur:Tottenham Hotspur Stadium', lesser: 'Newcastle United:St James\' Park,Aston Villa:Villa Park,Celtic:Celtic Park,Rangers:Ibrox,Benfica:Estádio da Luz,Porto:Estádio do Dragão,Ajax:Johan Cruyff Arena,Marseille:Stade Vélodrome,Borussia Dortmund:Westfalenstadion,Crystal Palace:Selhurst Park,Fulham:Craven Cottage,Wolverhampton Wanderers:Molineux' };
const pairs = (s) => s.split(',').map((x) => x.split(':'));
function matchUp(list, ask, askBack, why) {
  const all = pairs(list).filter(([a, b]) => !b.includes(a)), [a, b] = pick(all), others = all.filter((x) => x[0] !== a);
  return chance(0.5)
    ? build({ type: 'football', text: ask(a), answer: b, wrong: sample(others, 3).map((x) => x[1]), explanation: why(a, b) })
    : build({ type: 'football', text: askBack(b), answer: a, wrong: sample(others, 3).map((x) => x[0]), explanation: why(a, b) });
}
const nickname = (level) => matchUp(NICKNAMES[level], (a) => `What is the nickname of ${a}'s national football team?`, (b) => `Which country's national football team is nicknamed '${b}'?`, (a, b) => `${a}'s team is known as ${b}.`);
const ground = (level) => matchUp(HOMES[level], (a) => `What is the home ground of ${a}?`, (b) => `Which club's home ground is ${b}?`, (a, b) => `${a} play at ${b}.`);
const CUPS = 'Uruguay:1930 1950,Italy:1934 1938 1982 2006,West Germany:1954 1974 1990,Brazil:1958 1962 1970 1994 2002,England:1966,Argentina:1978 1986 2022,France:1998 2018,Spain:2010 2026,Germany:2014'.split(',').map((x) => x.split(':')).map(([c, y]) => [c, y.split(' ')]);
function worldCup(level) {
  const list = CUPS.flatMap(([c, ys]) => ys.map((y) => [c, y])).filter(([, y]) => (level === 'known' ? y >= 1998 : y < 1998));
  const [c, y] = pick(list);
  return build({ type: 'football', text: `Which country won the men's FIFA World Cup in ${y}?`, answer: c, wrong: shuffle(CUPS.map((x) => x[0]).filter((x) => x !== c && !(x.includes('Germany') && c.includes('Germany')) && x !== (y >= 1990 ? 'West Germany' : 'Germany'))), explanation: `${c} won the ${y} World Cup.` });
}
function leaguePoints(level) {
  const w = int(3, level === 'known' ? 9 : 24), d = int(1, 9), l = int(1, 9), r = w * 3 + d;
  return build({ type: 'football', text: `A team wins ${w}, draws ${d} and loses ${l} league matches. How many points does it have?`, answer: r, wrong: numbersNear(r, [w * 2 + d, w * 3 + d * 2, w * 3], { min: 1 }), explanation: `${w} × 3 + ${d} = ${r}. A win is worth 3 points and a draw 1.`, seconds: 25 });
}

export const FACTS = {
  football: {
    standard: [() => nickname('known'), () => ground('known'), () => worldCup('known'), () => leaguePoints('known')],
    advanced: [() => nickname('lesser'), () => ground('lesser'), () => worldCup('lesser'), () => leaguePoints('lesser')],
  },
  geography: {
    standard: [() => continent(known), countyTown, countyTown],
    advanced: [() => continent(lesser), countyCode],
  },
  capitals: {
    standard: [() => capital(known), () => countryOfCapital(known)],
    advanced: [() => capital(lesser), () => countryOfCapital(lesser)],
  },
  ...WORLD,
  science: {
    standard: [() => elementSymbol(COMMON), () => elementName(COMMON), speed],
    advanced: [() => elementSymbol(ELEMENTS), atomicNumber, force, ohm],
  },
  technology: {
    standard: [() => binaryToDecimal('standard'), () => trace('standard')],
    advanced: [() => binaryToDecimal('advanced'), decimalToBinary, hex, () => trace('advanced'), modulo],
  },
};
