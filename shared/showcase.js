// What players can put on their profile, and what each trophy takes to earn.
export const ANIMALS = { lion: 'Lion', elephant: 'Elephant', rhino: 'Rhino', buffalo: 'Buffalo', leopard: 'Leopard', cheetah: 'Cheetah', giraffe: 'Giraffe', zebra: 'Zebra', hippo: 'Hippo', crocodile: 'Crocodile', flamingo: 'Flamingo', ostrich: 'Ostrich', warthog: 'Warthog', wildebeest: 'Wildebeest', colobus: 'Colobus monkey', bongo: 'Mountain bongo', turtle: 'Sea turtle', roller: 'Lilac-breasted roller', hyena: 'Spotted hyena', dikdik: 'Dik-dik' };
export const ROLES = { 'content-creator': 'Content creator', teacher: 'Teacher', student: 'Student', gamer: 'Gamer', 'football-fan': 'Football fan', techie: 'Techie', artist: 'Artist', 'music-lover': 'Music lover', bookworm: 'Bookworm', farmer: 'Farmer', traveller: 'Traveller', runner: 'Runner', scientist: 'Scientist' };
export const TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion'];
const OVERALL = [30, 100, 300, 1000, 3000, 10000], CATEGORY = [15, 60, 200, 600, 2000, 6000];
export const SHOWCASE_MAX = 3;
export const need = (scope, tier) => (scope === 'overall' ? OVERALL : CATEGORY)[TIERS.indexOf(tier)];

// points: { overall: 120, math: 40, ... }   medals: achievement ids already earned
export function earned(points, medals = []) {
  const list = [];
  for (const [scope, p] of Object.entries(points)) for (const t of TIERS) if (p >= need(scope, t)) list.push(`trophy/${scope}-${t}`);
  return [...list, ...medals.map((m) => `medal/${m}`)];
}
// The best trophy in one category, and the next one to aim for.
export function progress(scope, points) {
  const n = TIERS.filter((t) => points >= need(scope, t)).length;
  return { tier: TIERS[n - 1] ?? null, next: TIERS[n] ?? null, target: TIERS[n] ? need(scope, TIERS[n]) : null };
}
