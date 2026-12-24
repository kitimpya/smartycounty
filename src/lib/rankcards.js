// Choose a shape, look through the pages, then save one page or all of them.
import { html, render, $, $$, dialog, toast, store } from './dom.js';
import { save } from './net.js';
import { SHAPES, pagesOf, drawRanks } from '../cards/ranks.js';
import { zip } from './zip.js';

export async function rankDialog(getData, file) {
  let shape = SHAPES[store.get('rankShape')] ? store.get('rankShape') : 'portrait', back = store.get('cardBack') === 'black' ? 'black' : 'green', page = 1, data, blob, turn = 0, busy = false;
  const many = !!navigator.canShare?.({ files: [new File([new Blob(['x'])], 'a.jpg', { type: 'image/jpeg' }), new File([new Blob(['x'])], 'b.jpg', { type: 'image/jpeg' })] });
  const closed = dialog(html`<div class="stack"><h2>Download this ranking</h2><div class="card-view" id="rank-view"><p class="muted">Making your picture</p></div>
    <div class="pager" id="rank-pages"></div>
    <div class="shapes" role="group" aria-label="Shape">${Object.entries(SHAPES).map(([id, [t, w, h, , , use]]) => html`<button type="button" data-shape="${id}" aria-pressed="${id === shape}"><b>${t}</b><small>${w} × ${h}</small><small>${use}</small></button>`)}</div>
    <div class="toggle" role="group" aria-label="Background">${[['green', 'Green'], ['black', 'Black']].map(([id, t]) => html`<button type="button" data-back="${id}" aria-pressed="${id === back}">${t}</button>`)}</div>
    <button type="button" class="btn primary big" data-one disabled>Download this page</button>
    <div class="actions"><button type="button" class="btn" data-all disabled>Download all pages</button>${many ? html`<button type="button" class="btn" data-share disabled>Share all pages</button>` : html`<button type="button" class="btn" data-close>Close</button>`}</div>${many ? html`<button type="button" class="text-link" data-close>Close</button>` : ''}</div>`);
  const box = $$('dialog').at(-1), view = $('#rank-view', box), keys = $$('[data-one],[data-all],[data-share]', box);
  const name = (p) => `countybattle-${file}-${shape}-${String(p).padStart(2, '0')}.jpg`;
  const draw = async () => {
    const mine = ++turn;
    keys.forEach((b) => { b.disabled = true; });
    try {
      data ??= await getData();
      const total = pagesOf(data.rows, shape);
      page = Math.min(page, total);
      render($('#rank-pages', box), total > 1 ? html`<button type="button" class="btn small" data-go="-1" ${page === 1 ? html`disabled` : ''}>Previous</button><span class="muted num">Page ${page} of ${total}</span><button type="button" class="btn small" data-go="1" ${page === total ? html`disabled` : ''}>Next</button>` : '');
      const made = await drawRanks(data, shape, page, back);
      if (mine !== turn || !box.isConnected) return;
      blob = made;
      const old = $('img', view)?.src;
      render(view, html`<img src="${URL.createObjectURL(made)}" alt="Preview of page ${page}">`);
      if (old) URL.revokeObjectURL(old);
      keys.forEach((b) => { b.disabled = false; });
    } catch (e) { if (mine === turn) render(view, html`<p class="error">${e.message || 'The picture could not be made. Try again.'}</p>`); }
  };
  const all = async (b) => {
    const label = b.textContent, total = pagesOf(data.rows, shape), files = [];
    for (let p = 1; p <= total; p++) { b.textContent = `Making ${p} of ${total}`; files.push({ name: name(p), blob: await drawRanks(data, shape, p, back) }); }
    b.textContent = label;
    return files;
  };
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || busy) return;
    const { shape: s, back: k, go: step } = b.dataset;
    if (s) { shape = s; page = 1; store.set('rankShape', s); }
    if (k) { back = k; store.set('cardBack', k); }
    if (step) page += Number(step);
    if (s || k) b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    if (s || k || step) { draw(); return; }
    if ('one' in b.dataset) { save(blob, name(page)); toast('Page downloaded.'); return; }
    if (!('all' in b.dataset || 'share' in b.dataset)) return;
    busy = true;
    try {
      const files = await all(b);
      if ('share' in b.dataset) await navigator.share({ files: files.map((f) => new File([f.blob], f.name, { type: 'image/jpeg' })) }).catch((x) => { if (x.name !== 'AbortError') throw x; });
      else if (files.length === 1) save(files[0].blob, files[0].name);
      else { save(await zip(files), `countybattle-${file}-${shape}.zip`); toast(`${files.length} JPG pictures downloaded in one ZIP file.`); }
    } catch { toast('That did not work. Try downloading one page at a time.'); } finally { busy = false; }
  });
  draw();
  await closed;
}
