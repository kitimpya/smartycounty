// Makes the flag and outline pictures for the Flags and Country Shapes quizzes. File names give nothing away.
// Usage: node scripts/world.mjs FOLDER   (a folder where flag-icons, world-atlas, topojson-client, d3-geo and i18n-iso-countries are installed)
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
  await writeFile(out('flag', c), await sharp(svg, { density: 110 }).resize(480, 360).webp({ quality: 84 }).toBuffer());
}
const world = need('world-atlas/countries-50m.json'), all = topo.feature(world, world.objects.countries).features;
for (const c of [...SHAPES.known, ...SHAPES.lesser]) {
  const f = all.find((x) => Number(x.id) === Number(iso.alpha2ToNumeric(c)));
  if (!f) throw new Error(`no outline for ${c}`);
  // The mainland and what lies near it, without far-off territories.
  const parts = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => ({ type: 'Polygon', coordinates: p })).map((g) => ({ g, a: geo.geoArea(g), at: geo.geoCentroid(g) })).sort((a, b) => b.a - a.a);
  const reach = Math.max(0.09, Math.sqrt(parts[0].a) * 1.5), near = parts.filter((p) => p.a > parts[0].a * 0.0008 && geo.geoDistance(p.at, parts[0].at) < reach);
  const shape = { type: 'GeometryCollection', geometries: near.map((p) => p.g) }, [x, y] = geo.geoCentroid(shape);
  const d = geo.geoPath(geo.geoAzimuthalEqualArea().rotate([-x, -y]).fitExtent([[16, 16], [464, 344]], shape))(shape);
  await writeFile(out('shape', c), await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><path d="${d}" fill="#22A35A" stroke="#0B5D30" stroke-width="2.500" stroke-linejoin="round"/></svg>`)).webp({ quality: 88 }).toBuffer());
}
console.log('done');
