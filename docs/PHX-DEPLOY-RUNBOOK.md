# PHX-004 Deploy Runbook (Firestick44 UK)

Ordered steps for first Hostinger deploy of **xohaibhsn/firestick44uk**.  
Noindex stays on until **PHX-007** go-live. Secrets live only in **hPanel → Environment variables** (never in git, chat, or tickets).

| Step | Owner | Cursor |
|---|---|---|
| **0 — Domain bought** | Buy/attach the production domain. | Wait. Do not start Node app setup without the domain. |
| **1 — Hostinger Node.js app** | hPanel login + 2FA only. Never share session. | Create Node.js app on the domain: **Node 20.x**, build `npm run build`, start `npm start`, Git repo **xohaibhsn/firestick44uk** branch **main**, auto-deploy on. |
| **2 — New MariaDB DB + user** | Create a **new** DB + user in hPanel. Copy password into env yourself. | Record DB host/port/user/**name** only. **Never** ask for or store `DB_PASSWORD`. |
| **3 — MEDIA_STORAGE_DIR** | Confirm File Manager layout if asked. | Choose an **absolute** path **outside** the app directory (inspect real hPanel File Manager layout at PHX-004). Example pattern only: `/home/<user>/media-firestick44uk` — replace with the real absolute path. |
| **4 — Environment variables** | Paste **owner-paste** secrets: `ADMIN_PASSWORD_HASH` (via `tools/admin-hash`), `DB_PASSWORD`, `SMTP_PASS` when ready, plus any optional `BACKUP_ENC_KEY` / Cloudinary / AI keys. | Fill all `setBy=cursor` vars from `config/phx-env-manifest.json`. **STOP** at owner-paste fields. Validate with `node scripts/phx-env-check.js` semantics / later `/api/admin-env-health`. |
| **5 — DB bootstrap** | If using `--print-sql`: open **this project's NEW DB only** in phpMyAdmin (verify name; **no other project DB selected**), paste SQL, confirm. | Dry-run bootstrap first. Then either `PHX_BOOTSTRAP_APPLY=1` + `--apply` (if Hostinger terminal/SSH exists) **or** `--print-sql` for owner paste. Re-run until **0 changes**. |
| **6 — First deploy** | Watch Completed vs Current deploy SHA in hPanel. | Confirm auto-deploy Completes at the intended commit SHA; Current matches Completed. |
| **7 — Env health + smoke** | Log into admin once (username **admin**). | Call `/api/admin-env-health` (authenticated) and run `node scripts/phx-smoke.js --base https://<domain>`. Fix any FAIL before continuing. |
| **8 — Media persistence** | Upload one image via admin UI if Cursor cannot. | Upload one image → `phx-smoke.js --base … --media-url /media/...` → redeploy → same URL still 200 + nosniff + immutable. |
| **9 — Visual checklist** | Spot-check storefront on phone + desktop. | PHX-016 reviews visible; PHX-010 promo hydration: **no console #418**. |
| **10 — STOP** | Do not request indexing. | **Noindex stays.** Go-live indexing is **PHX-007** only. |

## Rollback notes

- Prefer redeploying the previous known-good Git SHA via hPanel auto-deploy (FF history on `main`).
- **Never click “Stop running processes”** in hPanel Node UI unless Hostinger support directs it — it can strand the app without a clean restart path.
- Env mistakes: fix the single variable in hPanel and redeploy/restart; do not paste secrets into tickets.
- DB: bootstrap is additive/idempotent; do not drop tables; do not point env at another project’s DB.

## Other-project isolation

- Never reuse DB names containing the old other-project brand token or denylisted staging names (`u992747032_f4ukstg13` and the matching production schema name).
- Never open phpMyAdmin with another project’s database selected when pasting SQL.
- Media root must be unique to this app and outside its deploy directory (deploys wipe the app tree).

## Where each secret lives

| Secret | Location |
|---|---|
| `ADMIN_PASSWORD_HASH` | hPanel env only (generate with `tools/admin-hash/make-admin-hash.cmd`; clipboard clears) |
| `DB_PASSWORD` | hPanel env only (owner-created) |
| `SMTP_PASS` | hPanel env only |
| `BACKUP_ENC_KEY` | hPanel env only (64 hex) |
| `CLOUDINARY_API_SECRET` | hPanel env only (if Cloudinary used) |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | hPanel env only (optional SEO) |

Username for master login is fixed: **admin**.

## Related tools

- Env table: `config/phx-env-manifest.json` + `node scripts/phx-env-check.js`
- Admin probe: `GET /api/admin-env-health` (permission `settings.manage`)
- Smoke: `node scripts/phx-smoke.js --base https://<domain> [--media-url /media/…]`
- Evidence encoding: `tools/evidence/check-encoding.js` / `write-utf8.js`
