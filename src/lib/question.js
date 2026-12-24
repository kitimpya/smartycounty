import { html } from './dom.js';
export const KEYS = ['A', 'B', 'C', 'D'];
export const sudokuGrid = ({ size, boxRows, boxCols, grid, cell }) => html`<div class="sudoku s${size}" style="grid-template-columns:repeat(${size},1fr)" role="img" aria-label="${size} by ${size} Sudoku. The highlighted square is in row ${Math.floor(cell / size) + 1}, column ${(cell % size) + 1}. Rows: ${Array.from({ length: size }, (_, r) => grid.slice(r * size, r * size + size).map((v) => v || 'blank').join(' ')).join('; ')}">${grid.map((v, i) => {
  const c = i % size, r = Math.floor(i / size);
  return html`<span class="${i === cell ? 'ask' : ''} ${(c + 1) % boxCols === 0 && c < size - 1 ? 'br' : ''} ${(r + 1) % boxRows === 0 && r < size - 1 ? 'bb' : ''}">${i === cell ? '?' : v || ''}</span>`;
})}</div>`;

// Whatever goes between the question and its answers.
export const extra = (q) => (q.type === 'sudoku' ? sudokuGrid(q.payload) : q.payload?.image ? html`<div class="q-pic pic-${q.payload.kind}"><img src="${q.payload.image}" alt="${q.payload.kind === 'flag' ? 'A national flag' : 'The outline of a country'}" width="480" height="360"></div>` : '');
