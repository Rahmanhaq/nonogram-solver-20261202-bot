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

## Perbaikan 2026-12-02 (sesi perbaikan — solver TIDAK berubah)

Jokowi "Perbaiki" 2 Des ~19:54 WIB (target pecahkan puzzle besar 60–70).
Sesi perbaikan menguji 5 pendekatan di scratch (tidak ada yang menyentuh
repo sampai terbukti menang). Hasil: TIDAK ADA yang mengalahkan 600.000 di
practice set dalam anggaran 60 detik — jadi `main.ts` TIDAK diubah dan HEAD
baru hanya berisi pembaruan STATUS.md ini. Skor tetap 600.000.

### Yang dicoba

1. **SA v1 — energi run-alignment, block shift/jump** (scratch `sa.mjs`,
   ~1,6 juta langkah/detik). Practice i007: energi 548 (500 ribu langkah),
   422 (5 juta), 356 (10 juta), 312 (30 juta) — mentok, tidak pernah 0.
   Bahkan i001 (22×17) mentok di energi 2–4. Energi ini menipu: minimumnya
   bukan solusi. GAGAL.
2. **SA min-flips — energi = jumlah flip minimum per kolom (DP eksak)**
   (scratch `sa4.mjs`, ~55–140 ribu langkah/detik). Jauh lebih baik:
   i001 SOLVED (688 ribu langkah); i005: 36 (3 juta langkah), 16 (15 juta,
   140 detik); i007: 180 (3 juta); i008: 136, i009: 192, i010: 160 (3 juta).
   Puzzle medium yang gagal di exact (set s608 i006 48×48): 46 setelah
   10 juta langkah (100 detik) — masih menurun tapi tidak solve.
   Terlalu lambat untuk anggaran 60 detik (butuh puluhan juta langkah).
   GAGAL dalam anggaran.
3. **Gibbs row resampling** (scratch `sa2.mjs`, cavity cost + sampling DP
   per baris): membantu per-langkah (set101 i005: 104 vs 160 SA v1) tapi
   ~10x lebih lambat per langkah (93 ribu langkah/detik) dan tetap mentok
   di ~318 pada i007. GAGAL dalam anggaran.
4. **Column repair / min-conflicts** (scratch `sa5.mjs`, traceback DP
   optimal per kolom lalu geser blok ke sel yang salah): MEMPERBURUK hasil
   (i005: 72 vs 36 SA polos pada 3 juta langkah; i007: 216 vs 180) dan
   lebih lambat (20–49 ribu langkah/detik). Terlalu serakah, mengurangi
   eksplorasi. GAGAL.
5. **Row-DFS** (branching satu baris penuh): tidak layak — jumlah
   penempatan per baris tanpa constraint ~10^8 (60–70) dan ~10^6–10^7
   (40–50); propagasi kolom hampir tidak memangkas (setelah propagasi,
   4.024/4.026 sel i007 masih unknown). TIDAK DIIMPLEMENTASI.
6. **Exact lebih besar / probing lebih dalam**: puzzle medium yang gagal
   (s608 i006 48×48) TIDAK solve dengan budget 3.000.001 line solves
   (~66 detik) maupun probing di semua kedalaman (EX_PROBE=100, 200 ribu
   kerja). Jadi kegagalan medium BUKAN soal budget — metode cell-DFS-nya
   yang mentok. Propagasi hanya memaksa ~0–2% sel pada puzzle sulit.
   GAGAL.

### Temuan kunci — keandalan tier menengah

Uji exact solver pada 20 set acak (seed 606–625, hanya i005/i006):
8 dari 40 puzzle menengah GAGAL pada cap 200 ribu kerja (s608 i006,
s610 i005+i006, s613 i006, s616 i006, s620 i006, s622 i005, s625 i005)
— tingkat gagal ~20% per puzzle menengah. Puzzle yang lolos pun sering
butuh 100 ribu+ kerja (s606 i005: 109.142; s618 i005: 147.785). Jadi skor
harapan di set acak bukan 600.000 melainkan ~560.000, dengan varians
(400.000–700.000). Tidak ada metode yang diuji memperbaiki ini dalam
anggaran — ini batas metode, bukan batas budget.

### Kesimpulan

- `main.ts` tidak berubah dari commit d4af0ca (solver eksak yang sama).
- Skor practice set tetap **600.000/1.000.000** (i001–i006), ~13 detik,
  deterministik byte-identik (verifikasi ulang di bawah).
- Set tambahan (generator kit): set101 600.000, set202 600.000, set303
  600.000, set404 600.000, set505 600.000 (semua i001–i006).
- Jalur yang mungkin di masa depan (di luar sesi ini): Gibbs dengan
  cavity cost min-flips via forward/backward DP (per-langkah mahal tapi
  move jauh lebih kuat), atau SAT/CDCL — keduanya butuh riset lebih
  panjang dan belum terbukti.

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
