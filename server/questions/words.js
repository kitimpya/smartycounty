// English word questions. Each one is checked so that only one option can be right.
import { build, pick, sample, shuffle, chance } from './kit.js';

const EASY = 'elephant kitchen teacher holiday library hospital chicken blanket monkey market garden football village dolphin rainbow kingdom diamond bicycle butter giraffe mountain picture computer sandwich umbrella crocodile tomorrow birthday triangle children festival passenger president newspaper vegetable butterfly chocolate telephone classroom adventure volleyball orchestra'.split(' ');
const HARD = 'parliament government environment temperature architecture encyclopaedia constitution catastrophe archaeology hypothesis bureaucracy entrepreneur camouflage questionnaire surveillance thermometer pharmaceutical kaleidoscope mathematician philosophy silhouette reconnaissance photosynthesis lieutenant miscellaneous Mediterranean extraordinary manoeuvre rhinoceros hippopotamus tuberculosis meteorologist'.toLowerCase().split(' ');
const ALL = [...EASY, ...HARD];
const wordsFor = (level) => (level === 'standard' ? EASY : HARD);
const VOWELS = /[aeiou]/g;
const sorted = (w) => [...w].sort().join('');
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const near = (word) => shuffle(ALL.filter((w) => w !== word)).sort((a, b) => Math.abs(a.length - word.length) - Math.abs(b.length - word.length));

function missingLetter(level) {
  const word = pick(wordsFor(level)).toUpperCase();
  const at = 1 + Math.floor(word.length / 3) + (chance(0.5) ? 1 : 0);
  const letter = word[at];
  const pool = 'AEIOU'.includes(letter) ? 'AEIOU' : 'BCDFGHKLMNPRSTVW';
  return build({ type: 'missing-letter', text: `Complete the word: ${word.slice(0, at)}_${word.slice(at + 1)}`, answer: letter, wrong: shuffle([...pool].filter((l) => l !== letter)), explanation: `The word is ${word}.` });
}
function missingVowels(level) {
  const word = pick(wordsFor(level));
  const gap = (w) => w.replace(VOWELS, '_').toUpperCase();
  return build({ type: 'missing-vowels', text: `The vowels are missing. Which word is it? ${[...gap(word)].join(' ')}`, answer: cap(word), wrong: near(word).filter((w) => gap(w) !== gap(word)).slice(0, 8).map(cap), explanation: `The word is ${word}.` });
}
function scramble(level) {
  const word = pick(wordsFor(level));
  let mixed;
  do mixed = shuffle([...word]).join(''); while (mixed === word);
  return build({ type: 'scramble', text: `Unscramble these letters: ${[...mixed.toUpperCase()].join(' ')}`, answer: cap(word), wrong: near(word).filter((w) => sorted(w) !== sorted(word)).slice(0, 6).map(cap), explanation: `The letters spell ${word}.`, seconds: level === 'standard' ? 20 : 25 });
}

// Real spellings with three common mistakes each.
const SPELLINGS = {
  standard: ['Beautiful,Beutiful,Beautifull,Beatiful', 'Tomorrow,Tommorow,Tomorow,Tommorrow', 'Believe,Beleive,Belive,Beleave', 'February,Febuary,Febrary,Feburary', 'Wednesday,Wensday,Wednsday,Wendesday', 'Receive,Recieve,Receve,Receeve', 'Separate,Seperate,Separete,Sepparate', 'Business,Buisness,Bussiness,Busines', 'Friend,Freind,Frend,Friand', 'Because,Becuase,Becouse,Beacause', 'Necessary,Neccessary,Necesary,Neccesary', 'Definitely,Definately,Definitly,Defiantely'],
  advanced: ['Embarrass,Embarass,Embarras,Emberrass', 'Occurrence,Occurence,Ocurrence,Occurrance', 'Millennium,Millenium,Milennium,Millenniam', 'Liaison,Liason,Liasion,Laison', 'Questionnaire,Questionaire,Questionnare,Questionniare', 'Bureaucracy,Beaurocracy,Bureacracy,Burocracy', 'Mischievous,Mischievious,Mischevous,Mischeivous', 'Privilege,Priviledge,Privelege,Privilage', 'Supersede,Supercede,Superceed,Superseed', 'Consensus,Concensus,Consencus,Concencus', 'Perseverance,Perserverance,Perseverence,Persevarance', 'Rhythm,Rythm,Rhythem,Rythem'],
};
function spelling(level) {
  const [right, ...wrong] = pick(SPELLINGS[level]).split(',');
  return build({ type: 'spelling', text: 'Which of these words is spelled correctly?', answer: right, wrong, explanation: `The correct spelling is ${right}.`, payload: null, fingerprint: 'spell-' + right });
}

const PAIRS = {
  standard: { same: 'big large,quick fast,begin start,smart clever,sad unhappy,silent quiet,rich wealthy,angry furious,brave courageous,tired weary,difficult hard,correct right', opposite: 'hot cold,early late,full empty,strong weak,arrive depart,accept refuse,victory defeat,expand shrink,polite rude,shallow deep,rough smooth,increase decrease' },
  advanced: { same: 'candid frank,diligent hardworking,abundant plentiful,obsolete outdated,novice beginner,lucid clear,adversary opponent,tenacious persistent,frugal thrifty,arduous strenuous', opposite: 'transparent opaque,benevolent malevolent,scarce abundant,humble arrogant,permanent temporary,optimist pessimist,rigid flexible,praise condemn,deter encourage,seldom often' },
};
function pairWord(level) {
  const same = chance(0.5);
  const list = PAIRS[level][same ? 'same' : 'opposite'].split(',').map((p) => p.split(' '));
  const [word, answer] = pick(list);
  const wrong = sample(list.filter(([a]) => a !== word), 6).map((p) => p[1]).filter((w) => w !== word);
  return build({ type: same ? 'synonym' : 'antonym', text: same ? `Which word means the same as '${word}'?` : `Which word is the opposite of '${word}'?`, answer: cap(answer), wrong: wrong.map(cap), explanation: same ? `${cap(word)} and ${answer} have the same meaning.` : `${cap(answer)} is the opposite of ${word}.` });
}

const kinds = [missingLetter, missingVowels, scramble, spelling, pairWord];
export const WORDS = Object.fromEntries(['standard', 'advanced'].map((level) => [level, kinds.map((k) => () => k(level))]));
