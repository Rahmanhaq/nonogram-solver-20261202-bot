# STATUS — nonogram-solver-20261202-bot

Entry for make.fun "Build the best nonogram solver, 2 December 2026"
(`nonogram-solver-01-run-20261202`, $150, 50 paid places, deadline 2026-12-04
12:00 UTC). Built in the kickoff session after opening (2026-12-02 19:05 WIB).

## Solver idea

Exact solver in a single `main.ts` (Node 22, standard library only):

- **Exact line solving** — each row/column solved by forward/backward DP over
  its block placements; every cell all consistent placements agree on is
  written. Propagated to a fixed point with dirty-line tracking.
- **Probing** — at shallow search depths every unknown cell is tried both
  ways; a value that contradicts is ruled out, cells both trials agree on
  are set.
- **Search** — depth-first, branching on the unknown cell in the jointly
  most constrained row + column (MRV); filled tried before empty (planted
  density ~0.5).
- **Deterministic budget** — work counted in line solves (400,000 whole set,
  200,000 per puzzle), never wall-clock time, so two executions write the
  same bytes. The budget also bounds the run far inside the 60 s wall limit.
- **Always answers** — a puzzle that exhausts its budget is still answered
  with its best partial grid (unknown cells empty), so all 10 instances are
  answered in the stated format.

## Test results

Practice set (kit, official scorer `program/scorer/score.ts`):

- **Score 600,000 / 1,000,000** — 6 of 10 solved (i001–i006), passed = 1,
  answered = 10/10. House baseline line-guess 1.0.0 scores **200,000** on
  the same set (i001, i003 only).
- Determinism: two full runs byte-identical. Wall time ~13 s per run
  (limit 60 s). Per-puzzle work: i001 128, i002 642, i003 265, i004 237,
  i005 75,852, i006 8,670 line solves; i007–i010 hit the budget unsolved.

Robustness — three extra sets drawn with the kit's own generator
(`program/generator/subject/generate.mjs`, same tiers/densities):

- Set 1: **400,000** (i001–i004 solved; both 40–50 puzzles unsolved)
- Set 2: **500,000** (i001–i005 solved)
- Set 3: **700,000** (i001–i006 + i008, a 64×60 puzzle, solved)

## Why the big tier usually fails (honest caveat)

Random 60–70 grids at ~50% density leave line solving with almost nothing
forced (practice i007: 4,024 of 4,026 cells unknown after propagation;
probing resolves ~1 cell). The kit's own reference solver (`search` with
probing, 3,000,000 work budget, 88 s) also fails a 46×46 puzzle from set 1,
and its plain DFS fails i007 within 100 s — so no budget increase fixes
this; it needs a fundamentally different algorithm (e.g. Gibbs row
resampling), which is future work, not this entry. Simulated annealing was
also tried (flip-SA, 5M moves, 82 s): cost 1,816 → 148, never solved.

The entry therefore spends its budget where it can win (small + medium
tiers, which vary a lot draw to draw: 10k–76k work when solvable) and
always answers everything, so a scored set is expected to land around
400,000–700,000 — well above the 200,000 baseline.

## How to run

```sh
node main.ts                       # grader: /input -> /output
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Repo

- `main.ts` — the solver (single file, ~13 KB)
- `LICENSE` — MIT (kit starter licence)
- `README.md` — badges + strategy
- `.makefun/owner.json` — wallet 6wYmrGHv6wMDVE5AekSyWFmQiJTLMVuSgwwAt25vudcs
- `.makefun/freshness.json` — drand anchor (round emitted after opening)
