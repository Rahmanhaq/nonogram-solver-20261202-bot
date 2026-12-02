// Nonogram solver: exact line solving (forward/backward DP over block placements),
// probing, and depth-first search with an MRV branch choice.
//
// Deterministic by construction: the search budget is counted in line solves,
// never in wall-clock time, so two runs write the same bytes. No randomness,
// no clock, no environment reads. Node 22 standard library only.
//
// Usage (grader): node /bot/main.ts  (reads /input/<id>/puzzle.txt, writes
// /output/<id>/solution.txt). Locally: MAKEFUN_INPUT_DIR=... MAKEFUN_OUTPUT_DIR=...
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

// Work budget, in line solves. The easy puzzles need ~85k work in total;
// the big random puzzles cannot be finished by search in any case, so the
// caps below bound the whole run far inside the 60 s wall budget
// (measured: 1 line solve ≈ 30–45 µs, so 400k work ≈ 12–18 s worst case).
const TOTAL_BUDGET = 400_000;
const PER_PUZZLE_BUDGET = 200_000;
const PROBE_MAX_DEPTH = 2;

let work = 0;
let workLimit = TOTAL_BUDGET;
let overBudget = false;

// ---------------------------------------------------------------- line solver
// Scratch buffers, reused across calls, sized for the longest line seen.
let scratchL = 0;
let fwd = null;
let bwd = null;
let fillMark = null;
let canEmpty = null;
let preE = null;
let preF = null;

function ensureScratch(L, k) {
  if (L <= scratchL && fwd.length >= (k + 1) * (L + 1) && bwd.length >= (k + 1) * (L + 2)) return;
  scratchL = Math.max(scratchL, L);
  const kk = Math.max(k, 40);
  fwd = new Uint8Array((kk + 1) * (scratchL + 1));
  bwd = new Uint8Array((kk + 1) * (scratchL + 2));
  fillMark = new Int32Array(scratchL + 1);
  canEmpty = new Uint8Array(scratchL);
  preE = new Int32Array(scratchL + 1);
  preF = new Int32Array(scratchL + 1);
}

// Solve one line exactly: `line` (UNKNOWN/FILLED/EMPTY) against `clue` (block
// lengths). Writes every cell all consistent placements agree on into `out`
// (UNKNOWN where placements disagree). Returns false on contradiction.
function solveLine(line, clue, out) {
  const L = line.length;
  const k = clue.length;
  ensureScratch(L, k);
  work++;
  if (work > workLimit) overBudget = true;
  const W1 = L + 1;
  const W2 = L + 2;
  // Boundary cells the DP loops never write: with reused scratch they would
  // carry stale values from an earlier line. fwd[j][0] (j blocks in an empty
  // prefix) is 0 for j >= 1; bwd[j][L] (blocks j.. in an empty suffix) is 0
  // for j < k. (Row fwd[0] and row bwd[k] are written in full below.)
  for (let j = 1; j <= k; j++) fwd[j * W1] = 0;
  for (let j = 0; j < k; j++) bwd[j * W2 + L] = 0;
  for (let i = 0; i < L; i++) {
    preE[i + 1] = preE[i] + (line[i] === EMPTY ? 1 : 0);
    preF[i + 1] = preF[i] + (line[i] === FILLED ? 1 : 0);
  }
  const noEmpty = (a, b) => preE[b] - preE[a] === 0;
  const noFilled = (a, b) => preF[b] - preF[a] === 0;
  // fwd[j][i]: blocks 0..j-1 fit in [0, i).
  for (let i = 0; i <= L; i++) fwd[i] = noFilled(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    const base = j * W1;
    const prev = (j - 1) * W1;
    for (let i = 1; i <= L; i++) {
      let ok = fwd[base + i - 1] === 1 && line[i - 1] !== FILLED;
      const s = i - len;
      if (!ok && s >= 0 && noEmpty(s, i)) {
        if (j === 1) ok = fwd[s] === 1;
        else ok = s >= 1 && line[s - 1] !== FILLED && fwd[prev + s - 1] === 1;
      }
      fwd[base + i] = ok ? 1 : 0;
    }
  }
  if (fwd[k * W1 + L] !== 1) return false;
  // bwd[j][i]: blocks j..k-1 fit in [i, L).
  for (let i = 0; i <= L; i++) bwd[k * W2 + i] = noFilled(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    const base = j * W2;
    const next = (j + 1) * W2;
    for (let i = L - 1; i >= 0; i--) {
      let ok = line[i] !== FILLED && bwd[base + i + 1] === 1;
      const e = i + len;
      if (!ok && e <= L && noEmpty(i, e)) {
        if (j === k - 1) ok = bwd[k * W2 + e] === 1;
        else ok = e < L && line[e] !== FILLED && bwd[next + e + 1] === 1;
      }
      bwd[base + i] = ok ? 1 : 0;
    }
  }
  // Cells that may be empty: some split of the blocks around them fits.
  for (let c = 0; c < L; c++) {
    if (line[c] === FILLED) { canEmpty[c] = 0; continue; }
    let e = 0;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W1 + c] === 1 && bwd[j * W2 + c + 1] === 1) { e = 1; break; }
    }
    canEmpty[c] = e;
  }
  // Cells some placement fills: mark every fitting block start, sweep a run.
  fillMark.fill(0, 0, L + 1);
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    const base = j * W1;
    const next = (j + 1) * W2;
    for (let s = 0; s + len <= L; s++) {
      if (!noEmpty(s, s + len)) continue;
      const left = j === 0 ? fwd[s] === 1 : s >= 1 && line[s - 1] !== FILLED && fwd[base + s - 1] === 1;
      if (!left) continue;
      const e = s + len;
      const right = j === k - 1 ? bwd[k * W2 + e] === 1 : e < L && line[e] !== FILLED && bwd[next + e + 1] === 1;
      if (!right) continue;
      fillMark[s]++;
      fillMark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += fillMark[c];
    const f = run > 0;
    const e = canEmpty[c] === 1;
    if (!f && !e) return false;
    out[c] = line[c] === FILLED ? FILLED : f && e ? UNKNOWN : f ? FILLED : EMPTY;
  }
  return true;
}

// ------------------------------------------------------------- propagation
// Line solving to a fixed point on `grid` (changed in place). Returns
// 'solved' | 'stuck' | 'contradiction'. `dirtyRows`/`dirtyCols` restrict the
// first pass (null = all lines dirty).
function propagate(puz, grid, dirtyRows, dirtyCols) {
  const { width: W, height: H, rows, cols } = puz;
  const rowDirty = dirtyRows ?? new Uint8Array(H).fill(1);
  const colDirty = dirtyCols ?? new Uint8Array(W).fill(1);
  const rowBuf = new Int8Array(W);
  const rowOut = new Int8Array(W);
  const colBuf = new Int8Array(H);
  const colOut = new Int8Array(H);
  for (let more = true; more;) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unknown = 0;
      for (let x = 0; x < W; x++) {
        rowBuf[x] = grid[y * W + x];
        if (rowBuf[x] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (!solveLine(rowBuf, rows[y], rowOut)) return 'contradiction';
      if (overBudget) return 'stuck';
      for (let x = 0; x < W; x++) {
        if (rowOut[x] !== rowBuf[x]) {
          grid[y * W + x] = rowOut[x];
          colDirty[x] = 1;
          more = true;
        }
      }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unknown = 0;
      for (let y = 0; y < H; y++) {
        colBuf[y] = grid[y * W + x];
        if (colBuf[y] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (!solveLine(colBuf, cols[x], colOut)) return 'contradiction';
      if (overBudget) return 'stuck';
      for (let y = 0; y < H; y++) {
        if (colOut[y] !== colBuf[y]) {
          grid[y * W + x] = colOut[y];
          rowDirty[y] = 1;
          more = true;
        }
      }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return 'stuck';
  return verify(puz, grid) ? 'solved' : 'contradiction';
}

function verify(puz, grid) {
  const { width: W, height: H, rows, cols } = puz;
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < H; y++) if (!same(lineClue(grid, y * W, W), rows[y])) return false;
  for (let x = 0; x < W; x++) {
    const cells = new Array(H);
    for (let y = 0; y < H; y++) cells[y] = grid[y * W + x];
    if (!same(lineClue(cells, 0, H), cols[x])) return false;
  }
  return true;
}

function lineClue(cells, off, n) {
  const out = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    if (cells[off + i] === FILLED) run++;
    else if (run > 0) { out.push(run); run = 0; }
  }
  if (run > 0) out.push(run);
  return out;
}

// ------------------------------------------------------------------- probing
// Try one cell both ways (line solving only, on copies). Returns the trial
// grid + status for the given value.
function trial(puz, grid, cell, value) {
  const g = grid.slice();
  g[cell] = value;
  const dr = new Uint8Array(puz.height);
  const dc = new Uint8Array(puz.width);
  dr[(cell / puz.width) | 0] = 1;
  dc[cell % puz.width] = 1;
  return { grid: g, status: propagate(puz, g, dr, dc) };
}

// Probing to a fixed point on `grid` (changed in place): each unknown cell
// tried filled and empty; a value that contradicts is ruled out, cells both
// trials agree on are set. Returns 'solved' | 'stuck' | 'contradiction'.
function probe(puz, grid) {
  let st = propagate(puz, grid, null, null);
  if (st !== 'stuck' || overBudget) return st;
  for (let moved = true; moved;) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== UNKNOWN) continue;
      const a = trial(puz, grid, cell, FILLED);
      if (a.status === 'solved') { grid.set(a.grid); return 'solved'; }
      const b = trial(puz, grid, cell, EMPTY);
      if (overBudget) return 'stuck';
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      let changed = false;
      if (a.status === 'contradiction') { grid.set(b.grid); changed = true; }
      else if (b.status === 'contradiction') { grid.set(a.grid); changed = true; }
      else {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === UNKNOWN && a.grid[i] !== UNKNOWN && a.grid[i] === b.grid[i]) {
            grid[i] = a.grid[i];
            changed = true;
          }
        }
        if (changed) {
          st = propagate(puz, grid, null, null);
          if (st !== 'stuck' || overBudget) return st;
        }
      }
      if (changed) moved = true;
    }
  }
  return 'stuck';
}

// ------------------------------------------------------------ branch + search
// The unknown cell in the row/column with the fewest unknown cells (MRV);
// ties break toward the cell whose row + column are jointly most constrained.
function branchCell(puz, grid) {
  const { width: W, height: H } = puz;
  const rowN = new Int32Array(H);
  const colN = new Int32Array(W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y * W + x] === UNKNOWN) { rowN[y]++; colN[x]++; }
  }
  let best = -1;
  let bestScore = Infinity;
  for (let y = 0; y < H; y++) {
    if (rowN[y] === 0) continue;
    for (let x = 0; x < W; x++) {
      if (grid[y * W + x] !== UNKNOWN) continue;
      const s = rowN[y] + colN[x];
      if (s < bestScore) { bestScore = s; best = y * W + x; }
    }
  }
  return best;
}

// Depth-first search for one solution. Probing runs at shallow depths, plain
// propagation deeper. Returns a solved grid, or null (contradiction everywhere
// or budget spent).
function dfs(puz, grid, depth) {
  if (overBudget) return null;
  const st = depth <= PROBE_MAX_DEPTH ? probe(puz, grid) : propagate(puz, grid, null, null);
  if (overBudget) return null;
  if (st === 'solved') return grid;
  if (st === 'contradiction') return null;
  const cell = branchCell(puz, grid);
  if (cell < 0) return null;
  for (const v of [FILLED, EMPTY]) {
    const g = grid.slice();
    g[cell] = v;
    const r = dfs(puz, g, depth + 1);
    if (r) return r;
    if (overBudget) return null;
  }
  return null;
}

// --------------------------------------------------------------------- driver
function parsePuzzle(text) {
  const lines = text.split('\n').filter((l) => l.length > 0);
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (s) => (s === '0' ? [] : s.split(' ').map(Number));
  const rows = lines.slice(1, 1 + height).map(clue);
  const cols = lines.slice(1 + height, 1 + height + width).map(clue);
  return { width, height, rows, cols };
}

function gridText(puz, grid) {
  const out = [];
  for (let y = 0; y < puz.height; y++) {
    let s = '';
    for (let x = 0; x < puz.width; x++) s += grid[y * puz.width + x] === FILLED ? '#' : '.';
    out.push(s);
  }
  return out.join('\n') + '\n';
}

function solveOne(puz) {
  const grid = new Int8Array(puz.width * puz.height);
  // This puzzle's allowance: its own cap, or what the global budget has left.
  workLimit = Math.min(TOTAL_BUDGET, work + PER_PUZZLE_BUDGET);
  overBudget = work >= workLimit;
  const solved = dfs(puz, grid, 0);
  return solved ?? grid;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const puz = parsePuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const grid = solveOne(puz);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(puz, grid));
}
