# Gate definition (PHX)

## Active suites

Run with Node **20.20.2**:

1. Every `scripts/phase-*-tests.js` **except** anything under `scripts/legacy-f4uk/`
2. Every `scripts/phx-*-tests.js` (includes `phx-010-tests.js`, `phx-014-tests.js`, `phx-016-tests.js`, `phx-017-tests.js`, `phx-018-tests.js`, `phx-019-tests.js`, `phx-020-tests.js`, `phx-021-tests.js`, …)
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
- Evidence encoding: `node tools/evidence/check-encoding.js <report-folder>` must exit 0 (0 UTF-8 BOM, 0 UTF-16)

## Evidence artifacts (BOM-free)

PowerShell 5.1 `Out-File -Encoding utf8` writes a **UTF-8 BOM**. Future report/log artifacts must be produced via:

```powershell
cmd /c "your-command 2>&1" | node tools/evidence/write-utf8.js path\to\out.log
node tools/evidence/check-encoding.js path\to\report-folder
```

Zip only after `check-encoding` exits 0.

## Deploy readiness (PHX-021)

- Admin hash (clipboard only): `tools/admin-hash/make-admin-hash.cmd`
- Env manifest: `config/phx-env-manifest.json` · validator `lib/envManifest.ts` · CLI `node scripts/phx-env-check.js`
- Admin probe: `GET /api/admin-env-health`
- Smoke: `node scripts/phx-smoke.js --base https://<domain>`
- Runbook: `docs/PHX-DEPLOY-RUNBOOK.md`

## Exclusions

- `scripts/legacy-f4uk/**` — history-bound F4UK suites (see that folder’s README); behavioural KEEP asserts re-gated via `scripts/phx-salvage/`
- `scripts/retired/**`, `scripts/legacy-archive/**` — not part of the gate
- `scripts/phx-salvage/_lib/**` — helpers only (not suites)

## Local media storage (PHX-019)

| Env | Required | Notes |
|---|---|---|
| `MEDIA_STORAGE_DIR` | **Yes in production** | Absolute path **outside** the app directory. Exact Hostinger path is decided in PHX-004. Dev/test defaults to `<repo>/.local-media` when unset. |
| `MEDIA_PROVIDER` | No (default `local`) | `local` \| `cloudinary`. Cloudinary is used **only** when `MEDIA_PROVIDER=cloudinary` **and** all `CLOUDINARY_*` are set. |

The media directory must be included in the PHX-007 backup plan (owner decision; do not change `scripts/backup/**` here).

Public URLs: `/media/<bucket>/<file>` (served by `/api/media`).  
Private receipts: `/media-private/receipts/<file>` (admin-only `/api/admin-receipt`).
