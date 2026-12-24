// Gives every address its own title, description and preview, and real text for search engines.
// The browser app then takes over the same page.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { one } from '../db.js';
import { countyBoard, home, playerBoard, publicProfile, streakBoard } from '../rankings.js';
import { getShare, headline } from '../share.js';
import { allowInline, esc } from './kit.js';
import { DESCRIPTION, countyPlace, graph, player, ranking } from './seo.js';
import { COUNTIES, countyBySlug } from '../../shared/counties.js';
import { CATEGORIES, categoryBySlug } from '../../shared/game.js';
import * as text from '../../shared/info.js';

const dist = fileURLToPath(new URL('../../dist/', import.meta.url));
let template;
// The styles and the theme script go inside the page, which saves two trips on a slow connection.
export async function loadTemplate() {
  template = await readFile(dist + 'index.html', 'utf8');
  const css = /<link rel="stylesheet"[^>]*href="(\/assets\/index-[^"]+\.css)"[^>]*>/.exec(template), theme = (await readFile(dist + 'theme.js', 'utf8')).replace(/^\/\/.*\n/, '').trim();
  if (css) { const text = await readFile(dist + css[1].slice(1), 'utf8'); template = template.replace(css[0], () => `<style>${text}</style>`); }
  template = template.replace('<script src="/theme.js"></script>', () => `<script>${theme}</script>`);
  allowInline(theme);
}

const HOME = { title: "County Battle — Kenya's Smartest County Quiz Game", description: DESCRIPTION };
const n = (x) => Number(x).toLocaleString('en-GB');
const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;
// Google Analytics through Tag Manager. The gtm.js event is what starts the tags set to run on every page.
const GTAG = `
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
`;
if (config.gtmId) allowInline(GTAG);

const plain = (title, description, noindex) => ({ title: `${title} | County Battle`, description, noindex });

const countyTable = (rows) => table(['Rank', 'County', 'Points', 'Matches'], rows.map((r) => [r.rank, link(`/county/${r.slug}`, r.name), n(r.points), n(r.matches)]));

const BOARDS = ['Rankings', '/leaderboards'];
const listOf = (rows) => rows.map((r) => [r.name, `/county/${r.slug}`]);
const byCategory = () => `<p>By category: ${CATEGORIES.map((c) => link(`/category/${c.slug}`, c.name)).join(', ')}</p>`;
const words = ({ title, body }, path, dated = true) => ({ h1: title, body: String(body), prose: true, trail: [[title, path]], ...(dated && { updated: text.UPDATED }) });

const PAGES = [
  [/^\/$/, async () => HOME],
  [/^\/how-to-play$/, async () => ({ ...plain('How to play', 'Pick your county, meet a real opponent and answer five questions. Every correct answer earns 3 points for your county.'), ...words(text.howTo, '/how-to-play') })],
  [/^\/donate$/, async () => ({ ...plain('Donate', 'Help keep County Battle free for all 47 counties. Donate any amount with M-Pesa, Airtel Money or card.'), h1: 'Support County Battle', body: '<p>The game is free. Donations pay for the servers and for new questions. Any amount from Ksh 20 helps. You can pay with M-Pesa, Airtel Money or card through Paystack.</p>', trail: [['Donate', '/donate']] })],
  [/^\/brand$/, async () => ({ ...plain('Brand and logo downloads', 'Download the County Battle logo, shield and app icon as PNG or SVG, with our colours, fonts and simple rules for using them.'), h1: 'Our logo and colours', trail: [['Brand', '/brand']],
    body: `<p>Writing about us, linking to us or posting your result? Take what you need.</p><ul><li>${link('/brand/county-battle-brand.zip', 'All files (zip)')}</li><li>${link('/brand/county-battle-logo.svg', 'Main logo')}</li><li>${link('/brand/county-battle-logo-light-background.svg', 'Logo for light backgrounds')}</li><li>${link('/brand/county-battle-shield.svg', 'Shield')}</li><li>${link('/brand/county-battle-app-icon.svg', 'App icon')}</li></ul><p>Colours: Lime #8CFF00, Logo green #A8F602, Forest #01411B, Night #080D14, Panel #111923, White #FFFFFF.</p>` })],
  [/^\/privacy$/, async () => ({ ...plain('Privacy policy', 'What County Battle stores about you, why, and how to delete it.'), ...words(text.privacy, '/privacy') })],
  [/^\/terms$/, async () => ({ ...plain('Terms of use', 'The rules for playing on County Battle: fair play, donations, website links and what happens if someone cheats.'), ...words(text.terms, '/terms') })],
  [/^\/(join|me|play|admin)$/, async (m) => plain({ join: 'Create your profile', me: 'My dashboard', play: 'Play', admin: 'Admin' }[m[1]], HOME.description, true)],
  // The preview that shows in WhatsApp names the friend who sent the link.
  [/^\/c\/(?<code>[\w-]+)$/, async (m) => {
    const c = await one('select p.username, n.name as county, g.name as category from friend_challenges c join profiles p on p.id = c.creator_id join counties n on n.id = p.county_id join categories g on g.id = c.category_id where c.code = $1', [m.groups.code]);
    const who = c ? `${c.username} from ${c.county}` : 'Someone';
    return { ...plain('You have been challenged', `${who} wants to face you in a five-question ${c?.category ?? 'quiz'} battle. Open the link to play. No sign-up needed.`, true), ogTitle: `${who} has challenged you` };
  }],
  [/^\/leaderboards$/, async () => {
    const rows = await countyBoard();
    return { ...plain('County leaderboard', "All 47 Kenyan counties ranked by the points their players have earned in County Battle quiz battles."), h1: 'County leaderboard', body: byCategory() + countyTable(rows), type: 'CollectionPage', trail: [BOARDS], entity: ranking('Kenyan counties by quiz points', listOf(rows)) };
  }],
  [/^\/leaderboards\/players$/, async () => {
    const { rows } = await playerBoard({});
    return { ...plain('Player leaderboard', 'The highest-scoring quiz players in Kenya, across all 47 counties.'), h1: 'Player leaderboard', body: table(['Rank', 'Player', 'County', 'Points'], rows.map((r) => [r.rank, link(`/u/${r.username}`, r.username), esc(r.county), n(r.points)])), type: 'CollectionPage', trail: [BOARDS, ['Players', '/leaderboards/players']] };
  }],
  [/^\/leaderboards\/streaks$/, async () => {
    const { rows } = await streakBoard({});
    return { ...plain('Winning streaks', 'The longest and current winning streaks on County Battle, by player and county.'), h1: 'Winning streaks', type: 'CollectionPage', trail: [BOARDS, ['Winning streaks', '/leaderboards/streaks']],
      body: `<p>Ranked wins in a row. A loss or a draw ends a streak.</p>${rows.length ? table(['Rank', 'Player', 'County', 'Current streak', 'Best streak'], rows.map((r) => [r.rank, link(`/u/${r.username}`, r.username), esc(r.county), n(r.streak), n(r.best)])) : ''}` };
  }],
  [/^\/leaderboards\/hall-of-fame$/, async () => ({ ...plain('Hall of Fame', 'The best three counties and players on County Battle, of all time and of every month.'), h1: 'Hall of Fame', type: 'CollectionPage', trail: [BOARDS, ['Hall of Fame', '/leaderboards/hall-of-fame']], body: '<p>The best three counties and players of every month.</p>' })],
  [/^\/daily$/, async () => ({ ...plain('Daily quiz', 'Five new questions every day, the same for everyone in Kenya. One try, about a minute. How does your county do today?'), h1: 'Daily quiz', trail: [['Daily quiz', '/daily']], body: '<p>Five questions, the same for everyone in Kenya today. You get one try. A new quiz opens every day at midnight.</p>' })],
  [/^\/category\/([\w-]+)$/, async (m) => {
    const c = categoryBySlug(m[1]);
    if (!c) return null;
    const rows = await countyBoard(c.id);
    return { ...plain(`Smartest county in ${c.name}`, `Which Kenyan county is best at ${c.name}? See all 47 counties ranked by points.`), h1: `Smartest county in ${c.name}`, body: byCategory() + countyTable(rows), type: 'CollectionPage', trail: [BOARDS, [c.name, `/category/${c.slug}`]], entity: ranking(`Kenyan counties by quiz points in ${c.name}`, listOf(rows)) };
  }],
  [/^\/county\/([\w-]+)$/, async (m) => {
    const c = countyBySlug(m[1]);
    if (!c) return null;
    const row = (await countyBoard()).find((r) => r.id === c.id);
    const top = (await playerBoard({ county: c.id })).rows.slice(0, 10);
    const standing = row.points ? `${c.name} is number ${row.rank} of 47 with ${n(row.points)} points.` : `${c.name} has no points yet. Be the first to score.`;
    return {
      ...plain(`${c.name} County quiz ranking`, `${standing} See ${c.name}'s top quiz players and play for your county.`, true), h1: `${c.name} County`,
      body: `<p>${esc(standing)}</p>${top.length ? table(['Player', 'Points'], top.map((r) => [link(`/u/${r.username}`, r.username), n(r.points)])) : ''}`,
      trail: [BOARDS, [c.name, `/county/${c.slug}`]], about: countyPlace(c),
    };
  }],
  [/^\/u\/([\w.-]+)$/, async (m) => {
    const p = await publicProfile(m[1]);
    if (!p) return null;
    return { ...plain(`${p.username} from ${p.county}`, `${p.username} has ${n(p.stats.points)} points and ${n(p.stats.wins)} wins for ${p.county} on County Battle.`, true), h1: p.username, canonical: `/u/${p.username}`, body: `<p>${link(`/county/${p.countySlug}`, `${p.county} County`)}. ${n(p.stats.points)} points, ${n(p.stats.wins)} wins.</p>`,
      type: 'ProfilePage', created: new Date(p.since).toISOString(), entity: player(p), trail: [['Players', '/leaderboards/players'], [p.username, `/u/${p.username}`]] };
  }],
  // Shared results open for anyone with the link but stay out of search, because they name players.
  [/^\/r\/(\w+)$/, async (m) => {
    const s = await getShare(m[1]);
    if (!s) return null;
    const h = headline(s);
    return { ...plain(h, `Representing ${s.data.county} on County Battle. Can you do better? Play a real person and earn points for your county.`, true), ogTitle: h, h1: h, image: s.voided ? null : `/og/${s.slug}.png` };
  }],
];

export async function renderPage(path) {
  let page = null, status = 200;
  for (const [re, make] of PAGES) { const m = re.exec(path); if (m) { page = await make(m); break; } }
  if (!page) { page = plain('Page not found', HOME.description, true); status = 404; }
  const canonical = config.publicUrl + (page.canonical ?? path);
  const image = config.publicUrl + (page.image ?? '/share.jpg');
  const meta = [
    `<title>${esc(page.title)}</title>`, `<meta name="description" content="${esc(page.description)}">`,
    status === 200 && !page.noindex ? `<link rel="canonical" href="${esc(canonical)}">` : '',
    page.noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="max-image-preview:large">',
    ...Object.entries({ 'og:type': 'website', 'og:site_name': 'County Battle', 'og:locale': 'en_KE', 'og:title': page.ogTitle ?? page.title, 'og:description': page.description, 'og:url': canonical, 'og:image': image, 'og:image:width': 1200, 'og:image:height': page.image ? 675 : 630, 'og:image:alt': page.ogTitle ?? page.title }).map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`),
    ...Object.entries({ 'twitter:card': 'summary_large_image', 'twitter:title': page.ogTitle ?? page.title, 'twitter:description': page.description, 'twitter:image': image }).map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`),
    page.noindex ? '' : `<script type="application/ld+json">${JSON.stringify(graph(page.canonical ?? path, page)).replace(/</g, '\\u003c')}</script>`,
    `<script type="application/json" id="cfg">${JSON.stringify({ turnstile: config.turnstileSiteKey, url: config.publicUrl, pay: !!config.paystackSecret })}</script>`,
    path === '/' ? `<script type="application/json" id="boot">${JSON.stringify(await home()).replace(/</g, '\\u003c')}</script>` : '',
    '<meta name="google-site-verification" content="9NLwsJqIe8cWYdioQ0BNyyqeawU3xG2feqXT98BeG8g">',
    config.gtmId && path !== '/admin' ? `<script async src="https://www.googletagmanager.com/gtm.js?id=${config.gtmId}"></script>\n    <script>${GTAG}</script>` : '',
  ].join('\n    ');
  let out = template.replace(/<!--head-->[\s\S]*?<!--\/head-->/, () => meta);
  // The home page keeps its ready-made hero. Every other page starts with its own heading.
  if (path !== '/') out = out.replace(/<!--main-->[\s\S]*?<!--\/main-->/, () => (page.h1 ? `<div class="wrap page${page.prose ? ' prose' : ''}"><h1>${esc(page.h1)}</h1>${page.body ?? ''}</div>` : '<div class="wrap page"><div class="loading" role="status">Loading</div></div>'));
  return { status, html: out };
}
