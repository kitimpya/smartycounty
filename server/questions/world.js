// Flags, country outlines and capitals. Pictures have names that do not say which country they show.
import { createHash } from 'node:crypto';
import { countries } from 'countries-list';
import { build, pick, sample } from './kit.js';

const list = (s) => s.split(' ');
// Left out: flags that look the same as another one (Chad and Romania), and outlines with disputed borders.
export const FLAGS = {
  known: list('KE UG RW ET SO EG NG GH ZM ZW SN MA DZ TN AO CM ML SD SS LR CD NA BW MZ FR DE IT ES PT GB IE SE NO DK FI GR BE CN JP IN PK TH VN SA AE QA US CA MX CU JM BR AR CL AU NZ'),
  lesser: list('BF NE GN GW GM TG GA CG CF DJ ER MW LS MR CV KM ST SC MU MG SL BG RS HR SI SK CZ EE LV LT IS LU MT AL MK BA MD BY AT PL HU AM AZ GE UZ TM KG TJ MN NP BT BD MM LA KH BN OM YE KW BH JO SY LB IR IQ PH UY PY EC PE CO VE GY SR PA CR NI HN GT SV BZ HT DO BS BB TT FJ PG WS TO VU SB'),
};
export const SHAPES = {
  known: list('KE UG TZ ET EG NG GH ZA CD MG FR DE IT ES GB NO SE GR TR US CA MX BR AR CL AU TH SA'),
  lesser: list('RW BI SS SD ZM ZW MW MZ AO NA BW TD NE ML CM GA SN GN LR CI TN DZ LY ER PT IE PL RO BG FI IS HU AT CH CZ PE CO EC BO PY UY VE CU PG MN IR IQ YE OM MM VN KH LA BD NP LK'),
};
export const worldFile = (kind, code) => `/world/${createHash('sha256').update(`county-battle:${kind === 'flag' ? 2 : 3}:${kind}:${code}`).digest('hex').slice(0, 14)}.${kind === 'flag' ? 'webp' : 'svg'}`;
const of = (code) => ({ code, ...countries[code] });
const NAMES = { CD: 'DR Congo', CG: 'Republic of the Congo', CI: 'Ivory Coast', US: 'United States', GB: 'United Kingdom' };
const nameOf = (c) => NAMES[c.code] ?? c.name;

function pictured(kind, pools, level) {
  const pool = pools[level].map(of), c = pick(pool), near = pool.filter((o) => o.continent === c.continent && o.code !== c.code), rest = pool.filter((o) => o.continent !== c.continent);
  const wrong = [...sample(near, level === 'known' ? 2 : 3), ...sample(rest, 3)].map(nameOf);
  return build({ type: kind, text: kind === 'flag' ? 'Which country has this flag?' : 'Which country has this shape?', payload: { image: worldFile(kind, c.code), kind }, answer: nameOf(c), wrong, explanation: kind === 'flag' ? `This is the flag of ${nameOf(c)}.` : `This is the outline of ${nameOf(c)}.` });
}
export const WORLD = {
  flags: { standard: [() => pictured('flag', FLAGS, 'known')], advanced: [() => pictured('flag', FLAGS, 'lesser')] },
  shapes: { standard: [() => pictured('shape', SHAPES, 'known')], advanced: [() => pictured('shape', SHAPES, 'lesser')] },
};
