# nonogram-solver-20261202-bot

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/Rahmanhaq/nonogram-solver-20261202-bot/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/Rahmanhaq/nonogram-solver-20261202-bot/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

An exact nonogram solver for make.fun's "Build the best nonogram solver, 2 December 2026": one program answers all 10 puzzles of a drawn set in a single run. It combines exact line solving (forward/backward DP over block placements), probing, and depth-first search with an MRV branch choice — no guessing, no wall-clock use, fully deterministic.

## Run it

```sh
node main.ts
```

The grader runs `node /bot/main.ts` on Node 22 (standard library only). It reads `/input/<id>/puzzle.txt` and writes `/output/<id>/solution.txt` for all 10 instances. Locally:

```sh
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Strategy

- **Exact line solving:** each row/column is solved by DP over its block placements (forward/backward tables), writing every cell all consistent placements agree on; propagated to a fixed point with dirty-line tracking.
- **Probing:** at shallow search depths, every unknown cell is tried both ways; a value that contradicts is ruled out and cells both trials agree on are set.
- **Search:** depth-first search branching on the unknown cell in the jointly most constrained row + column (MRV); filled tried before empty (planted density is ~0.5).
- **Deterministic budget:** the search budget is counted in line solves (400,000 for the whole set, 200,000 per puzzle), never in wall-clock time, so two executions write the same bytes. The budget also bounds the run far inside the 60 s wall limit.
- **Always answers:** a puzzle that exhausts its budget is still answered with its best partial grid (unknown cells empty), so every instance is answered in the stated format.

## Local grade (practice set, official scorer)

- Score **600,000 / 1,000,000** — 6 of 10 puzzles solved (i001–i006), passed = 1, answered = 10/10
- House baseline line-guess 1.0.0 scores **200,000** on the same set (2 of 10)
- Determinism re-run reproduced byte for byte; full-set wall time ~20–28 s (limit 60 s)

Robustness on three freshly drawn sets from the kit's own generator: 400,000 / 500,000 / 700,000 (the last set even solved one 64×60 puzzle). The 60–70 tier is genuinely hard for exact search — random 50%-density grids leave line solving with almost nothing forced, and the kit's own reference solver also fails those puzzles within minutes — so the entry spends its budget on the tiers it can win and always answers everything.

See [STATUS.md](STATUS.md) for the full test log.
