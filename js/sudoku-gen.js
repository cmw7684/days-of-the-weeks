// Sudoku generator with a unique-solution check. Seeded by date, so
// D-Man and C-boy get exactly the same puzzle on the same day.
import { rng, shuffle } from './util.js';

const BOX = i => Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3);

// Counts solutions up to `limit` (bitmask backtracking, fewest-candidates first).
export function countSolutions(grid, limit = 2, out) {
  const g = grid.slice();
  const row = new Array(9).fill(0), col = new Array(9).fill(0), box = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const v = g[i];
    if (v) {
      const b = 1 << v, r = Math.floor(i / 9), c = i % 9, x = BOX(i);
      if ((row[r] | col[c] | box[x]) & b) return 0;
      row[r] |= b; col[c] |= b; box[x] |= b;
    }
  }
  let count = 0;
  (function solve() {
    let best = -1, bestMask = 0, bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = ~(row[Math.floor(i / 9)] | col[i % 9] | box[BOX(i)]) & 0x3fe;
      let n = 0; for (let k = m; k; k &= k - 1) n++;
      if (n < bestN) { best = i; bestMask = m; bestN = n; if (n <= 1) break; }
    }
    if (best < 0) { count++; if (out && count === 1) out.push(...g); return; }
    if (bestN === 0) return;
    const r = Math.floor(best / 9), c = best % 9, x = BOX(best);
    for (let v = 1; v <= 9; v++) {
      const b = 1 << v;
      if (!(bestMask & b)) continue;
      g[best] = v; row[r] |= b; col[c] |= b; box[x] |= b;
      solve();
      g[best] = 0; row[r] &= ~b; col[c] &= ~b; box[x] &= ~b;
      if (count >= limit) return;
    }
  })();
  return count;
}

function fullGrid(r) {
  const g = new Array(81).fill(0);
  (function fill(i) {
    if (i === 81) return true;
    const used = new Set();
    for (let k = 0; k < 9; k++) {
      used.add(g[Math.floor(i / 9) * 9 + k]); used.add(g[k * 9 + (i % 9)]);
      const br = Math.floor(Math.floor(i / 9) / 3) * 3, bc = Math.floor((i % 9) / 3) * 3;
      used.add(g[(br + Math.floor(k / 3)) * 9 + bc + (k % 3)]);
    }
    for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], r)) {
      if (used.has(v)) continue;
      g[i] = v;
      if (fill(i + 1)) return true;
    }
    g[i] = 0; return false;
  })(0);
  return g;
}

// Can the puzzle be finished using only the two easiest techniques (naked and hidden singles)?
// Harder days must need more than that, so they can't be cracked just by scanning.
export function singlesOnly(grid) {
  const g = grid.slice();
  const cand = i => { if (g[i]) return 0; let m = 0x3fe; const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3;
    for (let k = 0; k < 9; k++) { m &= ~(1 << g[r * 9 + k]); m &= ~(1 << g[k * 9 + c]); m &= ~(1 << g[(br + Math.floor(k / 3)) * 9 + bc + k % 3]); } return m; };
  const units = [];
  for (let k = 0; k < 9; k++) {
    units.push([...Array(9)].map((_, j) => k * 9 + j), [...Array(9)].map((_, j) => j * 9 + k),
      [...Array(9)].map((_, j) => (Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 + (k % 3) * 3 + j % 3));
  }
  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < 81; i++) { const m = cand(i); if (m && !(m & (m - 1))) { g[i] = 31 - Math.clz32(m); progress = true; } }
    for (const u of units) for (let v = 1; v <= 9; v++) {
      const spots = u.filter(i => cand(i) & (1 << v));
      if (spots.length === 1 && !u.some(i => g[i] === v)) { g[spots[0]] = v; progress = true; }
    }
  }
  return g.every(Boolean);
}

// Number of starting clues for each level (1 = Breezy ... 6 = Scorcher).
const TARGET = { 1: 34, 2: 31, 3: 28, 4: 26, 5: 25, 6: 23 };

function attempt(r, target) {
  const solution = fullGrid(r);
  const puzzle = solution.slice();
  let clues = 81;
  // Remove cells in symmetric pairs (it looks nicer), keeping a unique solution.
  for (const i of shuffle([...Array(41).keys()], r)) {
    if (clues <= target) break;
    const j = 80 - i;
    const a = puzzle[i], b = puzzle[j];
    puzzle[i] = 0; puzzle[j] = 0;
    if (countSolutions(puzzle, 2) !== 1) { puzzle[i] = a; puzzle[j] = b; continue; }
    clues -= i === j ? 1 : 2;
  }
  // Then single cells, for the harder days.
  for (const i of shuffle([...Array(81).keys()], r)) {
    if (clues <= target) break;
    if (!puzzle[i]) continue;
    const a = puzzle[i]; puzzle[i] = 0;
    if (countSolutions(puzzle, 2) !== 1) { puzzle[i] = a; continue; }
    clues--;
  }
  return { puzzle, solution, clues };
}

export function generate(seed, level) {
  const r = rng('sudoku-' + seed);
  const target = TARGET[level] || 32;
  const needTricks = level >= 3;
  let best = null, bestScore = Infinity;
  for (let t = 0; t < 40; t++) {
    const g = attempt(r, target);
    const easy = needTricks && singlesOnly(g.puzzle);
    const score = g.clues + (easy ? 100 : 0);
    if (score < bestScore) { best = g; bestScore = score; }
    if (g.clues <= target && !easy) break;
  }
  return best;
}
