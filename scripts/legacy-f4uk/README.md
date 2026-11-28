# legacy-f4uk test archive

These `phase-*-tests.js` suites were moved out of the active gate set during **PHX-002**.

## Why

The new repo (`firestick44uk`) was imported as a single commit with **no F4UK git history**. Suites here fail because they:

- run `git diff` / `git show` / `git log` against SHAs that do not exist in this repository;
- enforce F4UK-era working-tree / commit-range **allowlists** that assume that history;
- freeze byte-identical comparisons against old F4UK baselines;
- or chain to another history-bound suite.

They are kept for reference only and are **not** run by the PHX gate definition in `scripts/README-gates.md`.

## Do not

- Re-add these to the default gate set without rewriting them for this repo’s history.
- Treat failures here as PHX-002 regressions.
