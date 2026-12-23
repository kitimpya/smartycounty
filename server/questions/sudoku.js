import { build, int, pick, shuffle } from './kit.js';

const BOX = { 4: [2, 2], 6: [2, 3], 9: [3, 3] }; // rows, columns in a box

const boxOf = (size, r, c) => {
  const [h, w] = BOX[size];
  return Math.floor(r / h) * (size / w) + Math.floor(c / w);
};

function masks(grid, size) {
  const row = new Array(size).fill(0), col = new Array(size).fill(0), box = new Array(size).fill(0);
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i]) continue;
    const r = Math.floor(i / size), c = i % size, b = 1 << grid[i];
    row[r] |= b; col[c] |= b; box[boxOf(size, r, c)] |= b;
  }
  return { row, col, box };
}

// Counts solutions, stopping at `limit`. With fill=true the grid keeps the first one found.
export function solve(grid, size, limit = 2, fill = false) {
  const m = masks(grid, size);
  let found = 0;
  const step = () => {
    let best = -1, bestOptions = null;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) continue;
      const r = Math.floor(i / size), c = i % size;
      const used = m.row[r] | m.col[c] | m.box[boxOf(size, r, c)];
      const options = [];
      for (let n = 1; n <= size; n++) if (!(used & (1 << n))) options.push(n);
      if (!options.length) return false;
      if (!bestOptions || options.length < bestOptions.length) { best = i; bestOptions = options; }
      if (options.length === 1) break;
    }
    if (best < 0) return ++found >= limit;
    const r = Math.floor(best / size), c = best % size, b = boxOf(size, r, c);
    for (const n of fill ? shuffle(bestOptions) : bestOptions) {
      const bit = 1 << n;
      grid[best] = n; m.row[r] |= bit; m.col[c] |= bit; m.box[b] |= bit;
      if (step()) return true;
      grid[best] = 0; m.row[r] ^= bit; m.col[c] ^= bit; m.box[b] ^= bit;
    }
    return false;
  };
  step();
  return found;
}

export function makePuzzle(size, holes) {
  const full = new Array(size * size).fill(0);
  solve(full, size, 1, true);
  const grid = [...full];
  let left = holes;
  for (const i of shuffle([...grid.keys()])) {
    if (!left) break;
    const keep = grid[i];
    grid[i] = 0;
    if (solve([...grid], size, 2) === 1) left--;
    else grid[i] = keep;
  }
  return { grid, full };
}

export function sudoku(level) {
  const size = level === 'standard' ? 4 : pick([6, 6, 9]);
  const holes = { 4: int(6, 8), 6: int(11, 15), 9: int(26, 32) }[size];
  for (;;) {
    const { grid, full } = makePuzzle(size, holes);
    const m = masks(grid, size);
    // Ask about a cell that its row, column and box settle, so it can be done in time.
    const fair = [...grid.keys()].filter((i) => {
      if (grid[i]) return false;
      const r = Math.floor(i / size), c = i % size;
      const used = m.row[r] | m.col[c] | m.box[boxOf(size, r, c)];
      let free = 0;
      for (let n = 1; n <= size; n++) if (!(used & (1 << n))) free++;
      return free === 1;
    });
    if (!fair.length) continue;
    const cell = pick(fair);
    const answer = full[cell];
    const wrong = shuffle(Array.from({ length: size }, (_, n) => n + 1).filter((n) => n !== answer));
    const [h, w] = BOX[size];
    return build({
      type: 'sudoku',
      text: 'Which number goes in the highlighted square?',
      payload: { size, boxRows: h, boxCols: w, grid, cell },
      answer, wrong,
      seconds: size === 4 ? 25 : 30,
      explanation: `${answer} is the only number missing from that square's row, column and box.`,
    });
  }
}
