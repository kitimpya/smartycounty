// A helper process that draws pictures. It starts when needed and stops when idle, so the image
// libraries never sit in the main server's memory. Finished pictures go to disk, not to memory.
import { writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

sharp.cache(false);
sharp.concurrency(1);
const layer = (x) => fileURLToPath(new URL(`../../dist/wear/${x}.webp`, import.meta.url));
const dress = (pieces) => { const [first, ...rest] = pieces.map(layer); return sharp(first).composite(rest.map((input) => ({ input }))); };

let queue = Promise.resolve();
process.on('message', ({ id, out, pieces, svg, people }) => {
  queue = queue.then(async () => {
    try {
      let img;
      if (pieces) img = await dress(pieces).webp({ quality: 86, effort: 2 }).toBuffer();
      else {
        // A share preview: put the dressed characters into the drawing, then turn it into a PNG.
        for (const [k, list] of Object.entries(people ?? {})) svg = svg.replace(`person:${k}`, `data:image/png;base64,${(await dress(list).png({ compressionLevel: 4 }).toBuffer()).toString('base64')}`);
        const { Resvg } = await import('@resvg/resvg-js'), font = (f) => fileURLToPath(new URL(`../assets/${f}`, import.meta.url));
        img = new Resvg(svg, { font: { fontFiles: [font('Inter-Medium.ttf'), font('Inter-ExtraBold.ttf')], loadSystemFonts: false, defaultFontFamily: 'Inter' } }).render().asPng();
      }
      await writeFile(`${out}.part`, img);
      await rename(`${out}.part`, out);
      process.send({ id, size: img.length });
    } catch (e) { process.send({ id, error: e.message }); }
  });
});
process.on('disconnect', () => process.exit(0));
