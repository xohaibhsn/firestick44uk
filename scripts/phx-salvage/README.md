# PHX-014 behavioural salvage

Re-gates **KEEP** assertions from `scripts/legacy-f4uk/` without restoring history-bound F4UK suites.

## Method

For each legacy suite:

| Code | Meaning |
|------|---------|
| **KEEP** | Current behaviour/contract (source scan, mocked handler, SSR/static, a11y, CSS). Ported into `phx-salv-*-tests.js`. |
| **HISTORY** | Dead SHA / history-show of old commits / approved-path allowlist / byte baseline / report paths. Not re-gated (`SKIP_HISTORY`). |
| **BRAND** | Old brand/domain/IDs/contacts/`firestick_` keys/media folders (unless rebased to `siteConfig` / neutral fixtures → KEEP). (`SKIP_BRAND`) |
| **SUPERSEDED** | Contradicts intentional PHX-002 / PHX-003 / PHX-016 changes (`SKIP_SUPERSEDED` + PHX id). |
| **ENV** | Live DB / HTTP / network. Left out. |
| **KNOWN_GAP** | Genuine KEEP behaviour that still fails on the current tree; dynamic gap: listed+fail → `GAP`, listed+pass → `FAIL stale_gap`. |
| **PROMOTED / REBASED** | Former gaps that now pass (or were rewritten to current-source truth) and are normal gated asserts. |

Each salvaged assertion is tagged `[legacy:<file>#<original ok name>]`.

## Rules

- No network modules against real hosts; no real `mysql2` connect; no dead F4UK SHAs / history-show of old commits.
- No old-brand **positive** strings except inside clearly negative assertions.
- `scripts/legacy-f4uk/**` stays byte-identical (read-only source).
- Runtime app code is never changed by salvage hardening (PHX-017).
- Generator/one-off tooling lives under `tools/phx-salvage-gen/` (not part of the gate).

## Run

```powershell
$env:PATH = 'C:\Users\LENOVO\.local-tools\node-v20.20.2-win-x64;' + $env:PATH
node scripts/phx-salvage/run-all.js
```

Shared helpers: `_lib/harness.js`.
