// Turns a pasted profile link into { platform, handle, url }, or throws a readable error.
const HOSTS = {
  'x.com': 'x', 'twitter.com': 'x', 'mobile.twitter.com': 'x', 'mobile.x.com': 'x',
  'facebook.com': 'facebook', 'm.facebook.com': 'facebook', 'web.facebook.com': 'facebook', 'fb.com': 'facebook',
  'instagram.com': 'instagram', 'm.instagram.com': 'instagram',
  'tiktok.com': 'tiktok', 'm.tiktok.com': 'tiktok',
  'youtube.com': 'youtube', 'm.youtube.com': 'youtube',
  'linkedin.com': 'linkedin', 'ke.linkedin.com': 'linkedin', 'm.linkedin.com': 'linkedin',
};
const RULES = {
  x: /^[A-Za-z0-9_]{1,15}$/,
  facebook: /^[A-Za-z0-9.]{3,50}$/,
  instagram: /^[A-Za-z0-9._]{1,30}$/,
  tiktok: /^[A-Za-z0-9._]{2,24}$/,
  youtube: /^[\p{L}\p{N}._-]{3,60}$/u,
  linkedin: /^[\p{L}\p{N}-]{3,100}$/u,
};
const RESERVED = new Set(['home', 'explore', 'search', 'settings', 'login', 'signup', 'share', 'i', 'intent', 'hashtag', 'messages', 'notifications', 'watch', 'groups', 'pages', 'events', 'marketplace', 'reel', 'reels', 'p', 'stories', 'story.php', 'permalink.php', 'photo.php', 'sharer', 'foryou', 'live', 'discover', 'tag', 'accounts', 'privacy', 'tos', 'people', 'gaming', 'help', 'about']);

export const PLATFORM_NAMES = { x: 'X', youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn' };

export function parseSocialUrl(input) {
  let raw = String(input ?? '').trim();
  if (!raw) throw new Error('Paste the link to your profile.');
  if (raw.length > 300) throw new Error('That link is too long.');
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  let u;
  try { u = new URL(raw); } catch { throw new Error('That does not look like a link.'); }
  if (u.username || u.password || u.port) throw new Error('That does not look like a profile link.');
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const platform = HOSTS[host];
  if (!platform) throw new Error('Use a link from X, Facebook, Instagram, TikTok, YouTube or LinkedIn.');
  let parts;
  try { parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { throw new Error('That does not look like a profile link.'); }

  let handle = parts[0] ?? '';
  if (platform === 'linkedin') {
    if (parts[0] !== 'in' || !parts[1]) throw new Error('Use your LinkedIn profile link. It looks like linkedin.com/in/your-name.');
    handle = parts[1];
  } else if (platform === 'youtube') {
    if (!handle.startsWith('@')) throw new Error('Use your YouTube channel link. It looks like youtube.com/@yourname.');
    handle = handle.slice(1);
  } else if (platform === 'tiktok') {
    if (!handle.startsWith('@')) throw new Error('Use your TikTok profile link. It looks like tiktok.com/@yourname.');
    handle = handle.slice(1);
  } else if (platform === 'facebook' && handle === 'profile.php') {
    const id = u.searchParams.get('id') ?? '';
    if (!/^\d{5,20}$/.test(id)) throw new Error('We could not find a profile in that Facebook link.');
    return { platform, handle: id, url: `https://www.facebook.com/profile.php?id=${id}`, needsUsername: true };
  } else if (handle.startsWith('@')) handle = handle.slice(1);

  if (RESERVED.has(handle.toLowerCase()) || !RULES[platform].test(handle)) {
    throw new Error('We could not find a username in that link. Open your own profile and copy its link.');
  }
  const url = {
    x: `https://x.com/${handle}`,
    facebook: `https://www.facebook.com/${handle}`,
    instagram: `https://www.instagram.com/${handle}/`,
    tiktok: `https://www.tiktok.com/@${handle}`,
    youtube: `https://www.youtube.com/@${encodeURIComponent(handle)}`,
    linkedin: `https://www.linkedin.com/in/${encodeURIComponent(handle)}`,
  }[platform];
  return { platform, handle, url };
}

export const USERNAME_RE = /^[A-Za-z0-9._-]{2,40}$/;

// A username made from the handle. Accents are dropped so it is safe in a link.
export function usernameFrom({ handle, needsUsername }) {
  if (needsUsername) return 'Player' + handle.slice(-6);
  const clean = handle.normalize('NFKD').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 32);
  return clean.length >= 2 ? clean : 'Player';
}

export const WEBSITE_PRICE = 149; // Ksh, paid once
export const DONATION = { min: 20, max: 100000, choices: [50, 100, 200, 500, 1000, 2500] }; // Ksh
// Checks a website address people pay to show. Only plain https sites on a real domain.
export function parseWebsite(input) {
  let raw = String(input ?? '').trim();
  if (!raw) throw new Error('Type your website address.');
  if (raw.length > 200) throw new Error('That address is too long.');
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw)) throw new Error('That does not look like a website address.');
  raw = raw.replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(raw)) raw = 'https://' + raw;
  let u;
  try { u = new URL(raw); } catch { throw new Error('That does not look like a website address.'); }
  if (u.username || u.password || u.port || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(u.hostname) || /\.(local|internal|localhost|test|onion)$/.test(u.hostname)) throw new Error('That does not look like a website address.');
  return u.href.replace(/\/$/, '');
}
export const siteName = (url) => new URL(url).hostname.replace(/^www\./, '');
