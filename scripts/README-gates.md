# Gate definition (PHX)

## Active suites

Run with Node **20.20.2**:

1. Every `scripts/phase-*-tests.js` **except** anything under `scripts/legacy-f4uk/`
2. Every `scripts/phx-*-tests.js` (includes `phx-016-tests.js` — home reviews single-row scroll)

Example (PowerShell):

```powershell
$env:PATH = 'C:\Users\LENOVO\.local-tools\node-v20.20.2-win-x64;' + $env:PATH
Get-ChildItem scripts\phase-*-tests.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
Get-ChildItem scripts\phx-*-tests.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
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

- `scripts/legacy-f4uk/**` — history-bound F4UK suites (see that folder’s README)
- `scripts/retired/**`, `scripts/legacy-archive/**` — not part of the gate
