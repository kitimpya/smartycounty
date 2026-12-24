// Makes the flag and outline pictures for the Flags and Country Shapes quizzes. File names give nothing away.
// Usage: node scripts/world.mjs FOLDER
// FOLDER is a folder where flag-icons, world-atlas, topojson-client, d3-geo and i18n-iso-countries are installed.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { FLAGS, SHAPES, worldFile } from '../server/questions/world.js';

const dir = process.argv[2], need = createRequire(pathToFileURL(`${dir}/x.js`));
const topo = need('topojson-client'), iso = need('i18n-iso-countries'), geo = await import(pathToFileURL(need.resolve('d3-geo')).href);
const out = (kind, code) => new URL(`../public${worldFile(kind, code)}`, import.meta.url);
for (const c of [...FLAGS.known, ...FLAGS.lesser]) {
  const svg = await readFile(`${dir}/node_modules/flag-icons/flags/4x3/${c.toLowerCase()}.svg`);
  await writeFile(out('flag', c), await sharp(svg, { density: 220 }).resize(960, 720).webp({ quality: 82 }).toBuffer());
}
// The outlines are plain flat vector pictures, sharp at any size.
const W = 960, world = need('world-atlas/countries-10m.json'), all = topo.feature(world, world.objects.countries).features;
const thin = (p, tol) => { // Douglas-Peucker: drops wiggles too small to see
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = len ? Math.abs(dy * (p[i][0] - a[0]) - dx * (p[i][1] - a[1])) / len : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (d > far) { far = d; at = i; } }
  return far > tol ? [...thin(p.slice(0, at + 1), tol).slice(0, -1), ...thin(p.slice(at), tol)] : [a, b];
};
const size = (r) => Math.abs(r.reduce((n, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return n + x * v - u * y; }, 0)) / 2;
for (const c of [...SHAPES.known, ...SHAPES.lesser]) {
  const f = all.find((x) => Number(x.id) === Number(iso.alpha2ToNumeric(c)));
  if (!f) throw new Error(`no outline for ${c}`);
  // The mainland and what lies near it, without far-off territories.
  const parts = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => ({ type: 'Polygon', coordinates: p })).map((g) => ({ g, a: geo.geoArea(g), at: geo.geoCentroid(g) })).sort((a, b) => b.a - a.a);
  const reach = Math.max(0.09, Math.sqrt(parts[0].a) * 1.5), near = parts.filter((p) => p.a > parts[0].a * 0.0008 && geo.geoDistance(p.at, parts[0].at) < reach);
  const shape = { type: 'GeometryCollection', geometries: near.map((p) => p.g) }, [x, y] = geo.geoCentroid(shape);
  const flat = geo.geoAzimuthalEqualArea().rotate([-x, -y]).fitExtent([[6, 6], [W - 6, W * 0.75 - 6]], shape);
  const rings = near.flatMap((p) => p.g.coordinates).map((r) => { const q = r.map(flat), h = q.length >> 1; return [...thin(q.slice(0, h + 1), 0.7).slice(0, -1), ...thin(q.slice(h), 0.7)].slice(0, -1); }).filter((r) => r.length > 3 && size(r) > 30);
  await writeFile(out('shape', c), `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 960 720"><path fill="#2FC46B" fill-rule="evenodd" d="${rings.map((r) => `M${r.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}Z`).join('')}"/></svg>`);
}
console.log('done');
