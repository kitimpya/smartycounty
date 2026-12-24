// What each kind of card says. Used by the picture and by the public result page.
import { n } from '../lib/dom.js';
import { categoryById } from '../../shared/game.js';

const rank = (r) => (r ? `#${n(r)}` : '–');
export function facts(card) {
  const f = full(card);
  const short = { 'Correct answers': 'Correct', 'Points': 'Points', 'Won, lost, drawn': 'Won, lost, drawn' };
  f.chips = f.rows.map(([k, v]) => [short[k] ?? k, String(v).replace(' of ', '/').replace('Friendly, unranked', 'Friendly').replace('General Knowledge', 'General')]);
  return f;
}
function full({ kind, data: d }) {
  const cat = d.category && categoryById(d.category).name;
  switch (kind) {
    case 'match': return { title: { win: 'Victory', loss: 'Full time', draw: 'Draw' }[d.outcome], big: `${d.score}–${d.rival.score}`, under: `against ${d.rival.username}, ${d.rival.county}`, rows: [['Category', cat], ['Correct answers', `${d.correct} of 5`], d.mode === 'ranked' ? [`Points for ${d.county}`, `+${d.total}`] : ['Match', d.mode === 'practice' ? 'Unranked' : 'Friendly, unranked'], ...(d.mode === 'ranked' ? [['Winning streak', d.streak]] : [])] };
    case 'streak': return { title: 'Winning streak', big: n(d.streak), under: `win${d.streak === 1 ? '' : 's'} in a row`, rows: [['Best streak', n(d.bestStreak)], ['Total wins', n(d.wins)], ['Matches', n(d.matches)]] };
    case 'category-streak': return { title: `${cat} streak`, big: n(d.streak), under: `win${d.streak === 1 ? '' : 's'} in a row`, rows: [['Best streak', n(d.bestStreak)]] };
    case 'national-rank': return { title: 'National ranking', big: rank(d.nationalRank), under: 'in Kenya', rows: [['Points', n(d.points)], ['Wins', n(d.wins)]] };
    case 'county-rank': return { title: 'County ranking', big: rank(d.countyRank), under: `in ${d.county}`, rows: [['Points', n(d.points)], ['Wins', n(d.wins)]] };
    case 'category-rank': return { title: `${cat} ranking`, big: rank(d.categoryRank), under: `in Kenya for ${cat}`, rows: [['Points', n(d.points)], ['Wins', n(d.wins)], ['Accuracy', `${d.accuracy}%`]] };
    default: return { title: 'Player statistics', big: n(d.points), under: 'points', rows: [['Won, lost, drawn', `${n(d.wins)}, ${n(d.losses)}, ${n(d.draws)}`], ['Win rate', `${d.winRate}%`], ['Accuracy', `${d.accuracy}%`], ['Best streak', n(d.bestStreak)]] };
  }
}
