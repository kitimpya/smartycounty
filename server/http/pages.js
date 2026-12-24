// Gives every address its own title, description and preview, and real text for search engines.
// The browser app then takes over the same page.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { many, one } from '../db.js';
import { countyBoard, home, playerBoard, publicProfile } from '../rankings.js';
import { getShare, headline } from '../share.js';
import { allowInline, esc } from './kit.js';
import { COUNTIES, countyBySlug } from '../../shared/counties.js';
import { CATEGORIES, categoryBySlug } from '../../shared/game.js';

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

const HOME = { title: "County Battle — Kenya's Smartest County Quiz Game", description: 'Represent your county on County Battle. Battle real players in mathematics, technology, science, geography and general knowledge quizzes.' };
const n = (x) => Number(x).toLocaleString('en-GB');
const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;
const crumbs = (...items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: config.publicUrl + path })) });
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

const PAGES = [
  [/^\/$/, async () => ({
    ...HOME,
    ld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'County Battle', url: config.publicUrl + '/' },
      { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'County Battle', url: config.publicUrl + '/', applicationCategory: 'GameApplication', operatingSystem: 'Any', description: HOME.description, offers: { '@type': 'Offer', price: '0', priceCurrency: 'KES' } }],
  })],
  [/^\/how-to-play$/, async () => plain('How to play', 'Pick your county, meet a real opponent and answer five questions. Every correct answer earns 3 points for your county.')],
  [/^\/donate$/, async () => plain('Donate', 'Help keep County Battle free for all 47 counties. Donate any amount with M-Pesa, Airtel Money or card.')],
  [/^\/brand$/, async () => ({ ...plain('Brand and logo downloads', 'Download the County Battle logo, shield and app icon as PNG or SVG, with our colours, fonts and simple rules for using them.'), h1: 'Our logo and colours' })],
  [/^\/privacy$/, async () => plain('Privacy policy', 'What County Battle stores about you, why, and how to delete it.')],
  [/^\/terms$/, async () => plain('Terms of use', 'The rules for playing on County Battle.')],
  [/^\/(join|me|play|admin)$/, async (m) => plain({ join: 'Create your profile', me: 'My dashboard', play: 'Play', admin: 'Admin' }[m[1]], HOME.description, true)],
  // The preview that shows in WhatsApp names the friend who sent the link.
  [/^\/c\/(?<code>[\w-]+)$/, async (m) => {
    const c = await one('select p.username, n.name as county, g.name as category from friend_challenges c join profiles p on p.id = c.creator_id join counties n on n.id = p.county_id join categories g on g.id = c.category_id where c.code = $1', [m.groups.code]);
    const who = c ? `${c.username} from ${c.county}` : 'Someone';
    return { ...plain('You have been challenged', `${who} wants to face you in a five-question ${c?.category ?? 'quiz'} battle. Open the link to play. No sign-up needed.`, true), ogTitle: `${who} has challenged you` };
  }],
  [/^\/leaderboards$/, async () => {
    const rows = await countyBoard();
    return { ...plain('County leaderboard', "All 47 Kenyan counties ranked by the points their players have earned in County Battle quiz battles."), h1: 'County leaderboard', body: countyTable(rows), ld: [crumbs(['Home', '/'], ['Leaderboards', '/leaderboards'])] };
  }],
  [/^\/leaderboards\/players$/, async () => {
    const { rows } = await playerBoard({});
    return { ...plain('Player leaderboard', 'The highest-scoring quiz players in Kenya, across all 47 counties.'), h1: 'Player leaderboard', body: table(['Rank', 'Player', 'County', 'Points'], rows.map((r) => [r.rank, link(`/u/${r.username}`, r.username), esc(r.county), n(r.points)])) };
  }],
  [/^\/leaderboards\/streaks$/, async () => plain('Winning streaks', 'The longest and current winning streaks on County Battle.')],
  [/^\/category\/([\w-]+)$/, async (m) => {
    const c = categoryBySlug(m[1]);
    if (!c) return null;
    return { ...plain(`Smartest county in ${c.name}`, `Which Kenyan county is best at ${c.name}? See all 47 counties ranked by points.`), h1: `Smartest county in ${c.name}`, body: countyTable(await countyBoard(c.id)), ld: [crumbs(['Home', '/'], ['Leaderboards', '/leaderboards'], [c.name, `/category/${c.slug}`])] };
  }],
  [/^\/county\/([\w-]+)$/, async (m) => {
    const c = countyBySlug(m[1]);
    if (!c) return null;
    const row = (await countyBoard()).find((r) => r.id === c.id);
    const top = (await playerBoard({ county: c.id })).rows.slice(0, 10);
    const standing = row.points ? `${c.name} is number ${row.rank} of 47 with ${n(row.points)} points.` : `${c.name} has no points yet. Be the first to score.`;
    return {
      ...plain(`${c.name} County`, `${standing} See ${c.name}'s top quiz players and play for your county.`), h1: `${c.name} County`,
      body: `<p>${esc(standing)}</p>${top.length ? table(['Player', 'Points'], top.map((r) => [link(`/u/${r.username}`, r.username), n(r.points)])) : ''}`,
      ld: [crumbs(['Home', '/'], ['Leaderboards', '/leaderboards'], [c.name, `/county/${c.slug}`])],
    };
  }],
  [/^\/u\/([\w.-]+)$/, async (m) => {
    const p = await publicProfile(m[1]);
    if (!p) return null;
    return { ...plain(`${p.username} from ${p.county}`, `${p.username} has ${n(p.stats.points)} points and ${n(p.stats.wins)} wins for ${p.county} on County Battle.`, !p.indexable), h1: p.username, canonical: `/u/${p.username}` };
  }],
  [/^\/r\/(\w+)$/, async (m) => {
    const s = await getShare(m[1]);
    if (!s) return null;
    const h = headline(s);
    return { ...plain(h, `Representing ${s.data.county} on County Battle. Can you do better? Play a real person and earn points for your county.`, s.kind !== 'match' || s.voided), ogTitle: h, h1: h, image: s.voided ? null : `/og/${s.slug}.png` };
  }],
];

export async function renderPage(path) {
  let page = null, status = 200;
  for (const [re, make] of PAGES) { const m = re.exec(path); if (m) { page = await make(m); break; } }
  if (!page) { page = plain('Page not found', HOME.description, true); status = 404; }
  const canonical = config.publicUrl + (page.canonical ?? path);
  const image = config.publicUrl + (page.image ?? '/og/home.png');
  const meta = [
    `<title>${esc(page.title)}</title>`, `<meta name="description" content="${esc(page.description)}">`,
    status === 200 ? `<link rel="canonical" href="${esc(canonical)}">` : '',
    page.noindex ? '<meta name="robots" content="noindex">' : '',
    ...Object.entries({ 'og:type': 'website', 'og:site_name': 'County Battle', 'og:title': page.ogTitle ?? page.title, 'og:description': page.description, 'og:url': canonical, 'og:image': image, 'og:image:width': 1200, 'og:image:height': 675 }).map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`),
    ...Object.entries({ 'twitter:card': 'summary_large_image', 'twitter:title': page.ogTitle ?? page.title, 'twitter:description': page.description, 'twitter:image': image }).map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`),
    ...(page.ld ?? []).map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`),
    `<script type="application/json" id="cfg">${JSON.stringify({ supabaseUrl: config.supabaseUrl, supabaseKey: config.supabaseKey, turnstile: config.turnstileSiteKey, url: config.publicUrl, pay: !!config.paystackSecret })}</script>`,
    path === '/' ? `<script type="application/json" id="boot">${JSON.stringify(await home()).replace(/</g, '\\u003c')}</script>` : '',
    '<meta name="google-site-verification" content="9NLwsJqIe8cWYdioQ0BNyyqeawU3xG2feqXT98BeG8g">',
    config.gtmId && path !== '/admin' ? `<script async src="https://www.googletagmanager.com/gtm.js?id=${config.gtmId}"></script>\n    <script>${GTAG}</script>` : '',
  ].join('\n    ');
  let out = template.replace(/<!--head-->[\s\S]*?<!--\/head-->/, () => meta);
  // The home page keeps its ready-made hero. Every other page starts with its own heading.
  if (path !== '/') out = out.replace(/<!--main-->[\s\S]*?<!--\/main-->/, () => (page.h1 ? `<div class="wrap page"><h1>${esc(page.h1)}</h1>${page.body ?? ''}</div>` : '<div class="wrap page"><div class="loading" role="status">Loading</div></div>'));
  return { status, html: out };
}

export async function sitemap() {
  const people = await many("select username from profiles where status = 'active' and allow_indexing order by last_seen_at desc limit 5000");
  const paths = ['/', '/how-to-play', '/donate', '/brand', '/leaderboards', '/leaderboards/players', '/leaderboards/streaks', '/privacy', '/terms', ...CATEGORIES.map((c) => `/category/${c.slug}`), ...COUNTIES.map((c) => `/county/${c.slug}`), ...people.map((p) => `/u/${p.username}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${esc(config.publicUrl + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
}
export const robots = () => `User-agent: *\nDisallow: /api/\nDisallow: /admin\nDisallow: /me\nDisallow: /play\nAllow: /\n\nSitemap: ${config.publicUrl}/sitemap.xml\n`;
