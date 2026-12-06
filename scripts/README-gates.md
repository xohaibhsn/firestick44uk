# Gate definition (PHX)

## Active suites

Run with Node **20.20.2**:

1. Every `scripts/phase-*-tests.js` **except** anything under `scripts/legacy-f4uk/`
2. Every `scripts/phx-*-tests.js` (includes `phx-014-tests.js`, `phx-016-tests.js`, `phx-017-tests.js`, `phx-018-tests.js`, …)
3. Every `scripts/phx-salvage/phx-salv-*-tests.js` (PHX-014/017 behavioural salvage; dynamic `GAP` / `FAIL stale_gap`)

Example (PowerShell):

```powershell
$env:PATH = 'C:\Users\LENOVO\.local-tools\node-v20.20.2-win-x64;' + $env:PATH
Get-ChildItem scripts\phase-*-tests.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
Get-ChildItem scripts\phx-*-tests.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
Get-ChildItem scripts\phx-salvage\phx-salv-*-tests.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
# or: node scripts/phx-salvage/run-all.js
```

## Also required on the gated tree

- `npm run lint` (or project lint script)
- `npx tsc --noEmit`
- `npm run build` (webpack; not Turbopack) with a temporary dummy `.env.local` that is deleted afterwards
- `npm audit` (report counts; do not `--force`)
- tracked-secrets check
- `git diff --check`
- isolated secret scan
- Tree binding: gated tree OID must equal `HEAD^{tree}`

## Exclusions

- `scripts/legacy-f4uk/**` — history-bound F4UK suites (see that folder’s README); behavioural KEEP asserts re-gated via `scripts/phx-salvage/`
- `scripts/retired/**`, `scripts/legacy-archive/**` — not part of the gate
- `scripts/phx-salvage/_lib/**` — helpers only (not suites)
