// Everything written for search engines and AI assistants: structured data, sitemap.xml, robots.txt and llms.txt.
import { config } from '../config.js';
import { many } from '../db.js';
import { esc } from './kit.js';
import { COUNTIES } from '../../shared/counties.js';
import { CATEGORIES } from '../../shared/game.js';
import { CONTACT_EMAIL } from '../../shared/site.js';
import { UPDATED } from '../../shared/info.js';

const url = (path) => config.publicUrl + path, id = (name) => ({ '@id': url(`/#${name}`) });
const KENYA = { '@type': 'Country', name: 'Kenya' };
export const DESCRIPTION = 'Represent your county on County Battle. Battle real players in mathematics, technology, science, geography, football and general knowledge quizzes.';

const ORGANIZATION = {
  '@type': 'Organization', ...id('organization'), name: 'County Battle', url: url('/'), slogan: '47 Counties. One Champion.', description: DESCRIPTION, areaServed: KENYA, email: CONTACT_EMAIL, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: CONTACT_EMAIL, availableLanguage: ['en', 'sw'] },
  logo: { '@type': 'ImageObject', ...id('logo'), url: url('/brand/county-battle-app-icon.png'), width: 1024, height: 1024 },
  founder: { '@type': 'Person', name: 'Blaire Gedi', url: 'https://x.com/BlaireGedi' },
};
const WEBSITE = { '@type': 'WebSite', ...id('website'), name: 'County Battle', alternateName: ['CountyBattle', 'countybattle.co.ke'], url: url('/'), inLanguage: 'en-KE', publisher: id('organization') };
// No ratings here: there are none yet, and Google does not allow made-up ones.
const GAME = {
  '@type': ['VideoGame', 'WebApplication'], ...id('game'), name: 'County Battle', url: url('/'), description: DESCRIPTION, image: url('/share.jpg'), inLanguage: 'en-KE',
  genre: ['Quiz', 'Trivia'], playMode: 'https://schema.org/MultiPlayer', numberOfPlayers: { '@type': 'QuantitativeValue', value: 2 }, gamePlatform: 'Web browser', applicationCategory: 'GameApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'KES' }, publisher: id('organization'),
};

const crumbs = (path, trail) => ({ '@type': 'BreadcrumbList', '@id': url(`${path}#breadcrumbs`), itemListElement: [['Home', '/'], ...trail].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(p) })) });
export const ranking = (name, rows) => ({ '@type': 'ItemList', name, itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: rows.length, itemListElement: rows.map(([label, p], i) => ({ '@type': 'ListItem', position: i + 1, name: label, url: url(p) })) });
export const countyPlace = (c) => ({ '@type': 'AdministrativeArea', name: `${c.name} County`, containedInPlace: KENYA });
export const player = (p) => ({
  '@type': 'Person', name: p.username, alternateName: p.username, url: url(`/u/${p.username}`), image: url(`/avatar/${p.avatar}.webp`), homeLocation: countyPlace({ name: p.county }),
  ...(p.social.length && { sameAs: p.social.map((s) => s.url) }),
});

// One connected graph for each page that may appear in search.
export function graph(path, page) {
  const more = page.about ? { about: page.about } : {};
  const web = { '@type': page.type ?? 'WebPage', '@id': url(`${path}#page`), url: url(path), name: page.title, description: page.description, inLanguage: 'en-KE', isPartOf: id('website'), primaryImageOfPage: { '@type': 'ImageObject', url: url('/share.jpg') }, ...more,
    ...(page.updated && { dateModified: page.updated }), ...(page.created && { dateCreated: page.created }), ...(page.entity && { mainEntity: page.entity }), ...(page.trail && { breadcrumb: { '@id': url(`${path}#breadcrumbs`) } }) };
  return { '@context': 'https://schema.org', '@graph': [ORGANIZATION, WEBSITE, ...(path === '/' ? [{ ...web, mainEntity: id('game') }, GAME] : [web]), ...(page.trail ? [crumbs(path, page.trail)] : [])] };
}

const day = (d) => (d ? new Date(d).toISOString() : null);
// /sitemap.xml lists one sitemap for each group, so Search Console shows how each group is doing.
let saved = { until: 0 };
export async function sitemap(group) {
  if (Date.now() > saved.until) saved = { until: Date.now() + 600000, groups: await sitemapGroups() };
  const { groups } = saved, head = '<?xml version="1.0" encoding="UTF-8"?>\n', ns = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
  const entry = (tag, address, when) => `<${tag}><loc>${esc(url(address))}</loc>${when ? `<lastmod>${when}</lastmod>` : ''}</${tag}>`;
  if (!group) {
    const newest = (rows) => rows.map((r) => r[1]).filter(Boolean).sort().at(-1);
    return `${head}<sitemapindex ${ns}>\n${Object.entries(groups).map(([name, rows]) => entry('sitemap', `/sitemap-${name}.xml`, newest(rows))).join('\n')}\n</sitemapindex>\n`;
  }
  return Object.hasOwn(groups, group) ? `${head}<urlset ${ns}>\n${groups[group].map(([p, when]) => entry('url', p, when)).join('\n')}\n</urlset>\n` : null;
}
async function sitemapGroups() {
  const [people, counties, categories] = await Promise.all([
    many("select p.username, (select max(created_at) from scoring_events e where e.profile_id = p.id) as at from profiles p where status = 'active' and allow_indexing order by last_seen_at desc limit 5000"),
    many('select county_id as id, max(created_at) as at from scoring_events group by 1'),
    many('select category_id as id, max(created_at) as at from scoring_events group by 1'),
  ]);
  // Dates come from the last match that changed the page. A page with no known date gets none, because Google stops trusting guessed ones.
  const at = (rows, key) => day(rows.find((r) => r.id === key)?.at), latest = day(counties.reduce((a, r) => (!a || r.at > a ? r.at : a), null));
  const players = people.map((p) => [`/u/${p.username}`, day(p.at)]);
  return {
    pages: [['/', latest], ['/daily', latest], ['/how-to-play', UPDATED], ['/brand'], ['/donate'], ['/privacy', UPDATED], ['/terms', UPDATED]],
    leaderboards: [['/leaderboards', latest], ['/leaderboards/players', latest], ['/leaderboards/streaks', latest], ['/leaderboards/hall-of-fame', latest], ...CATEGORIES.map((c) => [`/category/${c.slug}`, at(categories, c.id)])],
    counties: COUNTIES.map((c) => [`/county/${c.slug}`, at(counties, c.id)]),
    ...(players.length && { players }), // Google reports an empty sitemap as an error
  };
}

// Nothing is blocked. Private pages carry "noindex", which a search engine can only see if it may open them,
// and Google needs /api/ to draw the leaderboards when it reads a page.
export const robots = () => `# County Battle welcomes search engines and AI assistants.\n# A short guide for AI assistants: ${url('/llms.txt')}\n\nUser-agent: *\nAllow: /\n\nSitemap: ${url('/sitemap.xml')}\n`;

export function llms() {
  const item = (name, path, note) => `- [${name}](${url(path)}): ${note}`;
  return `# County Battle

> County Battle is a free online quiz game from Kenya. Two real players from different counties answer the same five questions at the same time, and their points count for their county on a leaderboard of all 47 counties.

- Address: ${url('/')}
- Slogan: 47 Counties. One Champion.
- Made by: Blaire Gedi (https://x.com/BlaireGedi)
- Contact: ${CONTACT_EMAIL}
- Language: English. Works in any phone or computer browser, with no app to install.
- Price: free. Donations are optional. Players can buy one website link for their profile for Ksh 149, paid once. It gives no advantage in the game.
- Accounts: optional. Guests get a ready-made name and character, and can register later to keep their scores.
- Ranked matches are always between real people. When nobody is free, a player can practise against a clearly labelled computer player. Practice is not saved and earns no points.
- Categories: ${CATEGORIES.map((c) => c.name).join(', ')}.
- Points: 3 for each correct answer, 3 more for winning, 1 each for a draw. The most in one match is 18. Points are never taken away for a wrong answer, and answering faster does not earn more points. If points are level, the player who used less time wins.
- Matches against strangers are ranked. Matches with a friend, through a shared link, are for fun and do not change points.
- "Smartest county" describes the quiz leaderboard. It is not a measure of intelligence or of school results, and points have no cash value.

## Main pages

${[item('Home', '/', 'choose a county, a category and a level, then play'), item('Daily quiz', '/daily', 'five new questions a day, the same for everyone, one try each'), item('How to play', '/how-to-play', 'the full rules, points, streaks, trophies and what happens if someone disconnects'), item('County leaderboard', '/leaderboards', 'all 47 counties ranked by points, updated after every match'), item('Player leaderboard', '/leaderboards/players', 'the highest-scoring players'), item('Winning streaks', '/leaderboards/streaks', 'current and longest streaks')].join('\n')}

## Leaderboards by category

${CATEGORIES.map((c) => item(c.name, `/category/${c.slug}`, `the 47 counties ranked in ${c.name}`)).join('\n')}

## Counties

${COUNTIES.map((c) => item(`${c.name} County`, `/county/${c.slug}`, `rank, points and top players for ${c.name}`)).join('\n')}

## Optional

${[item('Brand', '/brand', 'logo files, colours and how to write the name'), item('Donate', '/donate', 'support the site'), item('Privacy policy', '/privacy', 'what is stored and how to delete it'), item('Terms of use', '/terms', 'rules of fair play'), item('Sitemap', '/sitemap.xml', 'every public page')].join('\n')}
`;
}
