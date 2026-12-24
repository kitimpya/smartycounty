// Makes the files on the Brand page: node scripts/brand.js  ->  public/brand   (needs the "zip" command)
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { ON_LIGHT, iconSvg, logoSvg, shieldSvg } from '../shared/logo.js';

const out = fileURLToPath(new URL('../public/brand/', import.meta.url)), root = fileURLToPath(new URL('../', import.meta.url));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const put = async (name, svg, width) => {
  writeFileSync(`${out}${name}.svg`, svg);
  await sharp(new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()).png({ compressionLevel: 9, palette: true, quality: 95 }).toFile(`${out}${name}.png`);
};
await put('county-battle-logo', logoSvg(), 2000);
await put('county-battle-logo-light-background', logoSvg(ON_LIGHT), 2000);
await put('county-battle-shield', shieldSvg(), 1000);
await put('county-battle-shield-light-background', shieldSvg(ON_LIGHT), 1000);
await put('county-battle-app-icon', iconSvg('width="64" height="64"'), 1024);
// Two extra pictures, taken from the 3D art the game uses.
await sharp(`${root}public/art/trophy/overall-champion.webp`).png({ palette: true, quality: 95 }).toFile(`${out}county-battle-trophy.png`);
writeFileSync(`${out}read-me.txt`, `County Battle logo files
www.countybattle.co.ke/brand

PNG is for documents, posts and messages. SVG stays sharp at any size, for print and websites.
Use the files that end in "light-background" on white or pale colours, and the others on black or dark green.

Colours
Lime #8CFF00, Logo green #A8F602, Forest #01411B, Night #080D14, Panel #111923, White #FFFFFF
On light backgrounds: Leaf #4E9400, Ink #0C141D

Please keep clear space around the logo, and do not stretch, recolour or redraw it.
`);
execFileSync('zip', ['-qX', 'county-battle-brand.zip', ...['logo', 'logo-light-background', 'shield', 'shield-light-background', 'app-icon'].flatMap((n) => [`county-battle-${n}.png`, `county-battle-${n}.svg`]), 'county-battle-trophy.png', 'read-me.txt'], { cwd: out });
rmSync(`${out}read-me.txt`);
