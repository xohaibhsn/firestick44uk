# PHX-014 behavioural salvage

Re-gates **KEEP** assertions from `scripts/legacy-f4uk/` without restoring history-bound F4UK suites.

## Method

For each legacy suite:

| Code | Meaning |
|------|---------|
| **KEEP** | Current behaviour/contract (source scan, mocked handler, SSR/static, a11y, CSS). Ported into `phx-salv-*-tests.js`. |
| **HISTORY** | SHA / `git show` of old commits / approved-path allowlist / byte baseline / report paths. Not re-gated. |
| **BRAND** | Old brand/domain/IDs/contacts/`firestick_` keys/media folders (unless rebased to `siteConfig` / neutral fixtures → KEEP). |
| **SUPERSEDED** | Contradicts intentional PHX-002 / PHX-003 / PHX-016 changes. |
| **ENV** | Live DB / HTTP / network. Left out. |
| **KNOWN_GAP** | KEEP logic that fails on the current tree; reported as `GAP` (not PASS/FAIL). Berlin decides fixes. |
| **DEFERRED** | Tier B suite with fewer than 3 KEEP asserts after classification (matrix only). |

Each salvaged assertion is tagged `[legacy:<file>#<original ok name>]`.

## Rules

- No network modules against real hosts; no real `mysql2` connect; no `BASE_SHA` / `git show` of old commits.
- No old-brand **positive** strings except inside clearly negative assertions.
- `scripts/legacy-f4uk/**` stays byte-identical (read-only source).
- Runtime app code is never changed by this phase.

## Run

```powershell
$env:PATH = 'C:\Users\LENOVO\.local-tools\node-v20.20.2-win-x64;' + $env:PATH
node scripts/phx-salvage/run-all.js
```

Shared helpers: `_lib/harness.js`.
