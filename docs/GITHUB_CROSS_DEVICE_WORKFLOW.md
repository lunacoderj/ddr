# DDR Unified Campus Platform — GitHub Cross-Device Workflow

**Repository:** `https://github.com/lunacoderj/ddr.git`  
**Primary Branch:** `main`  
**Source of Truth:** GitHub (`origin/main`)  

Use this checklist whenever switching development between **PC Antigravity** and **Mobile Antigravity**.

---

## 1. Before Starting Work (Either Device)
1. Confirm you are in the DDR repository and on branch `main`:
   ```powershell
   git remote -v
   git branch --show-current
   ```
2. Pull the latest changes from GitHub:
   ```powershell
   git pull origin main
   ```
3. Verify the working tree is clean and inspect the latest commit hash:
   ```powershell
   git status -sb
   git log -3 --oneline
   ```
4. **Never begin editing from an outdated copy.**

---

## 2. After Completing Work (Either Device)
1. Run relevant typechecks and tests before committing (examples):
   ```powershell
   pnpm --filter @ddr/mobile typecheck
   pnpm --filter @ddr/mobile test
   pnpm --filter @ddr/admin typecheck
   pnpm --filter @ddr/admin test
   ```
2. Review every modified and untracked file (`git status --short` and `git diff --stat`).
3. Confirm **zero** secrets, `.env*`, `.dev.vars`, Firebase service-account JSONs, private keys, APKs/AABs, `node_modules`, or build caches are staged.
4. Stage only reviewed project source and documentation files, commit with a clear message, and push to `origin/main`:
   ```powershell
   git add <reviewed paths>
   git commit -m "feat(...): clear summary"
   git push origin main
   ```
5. Verify GitHub matches local `HEAD`:
   ```powershell
   git ls-remote origin refs/heads/main
   git log -1 --oneline
   git status -sb
   ```

---

## 3. Switching from PC → Mobile Antigravity
1. On PC, finish or cleanly checkpoint your task, run checks, commit, and push to `origin/main`.
2. Confirm `git status -sb` reads `## main...origin/main` (clean, not ahead).
3. On Mobile Antigravity, open `https://github.com/lunacoderj/ddr.git`, pull/sync `main`, and verify the latest commit hash matches the PC push **before** making any edits.

---

## 4. Switching from Mobile → PC Antigravity
1. On Mobile Antigravity, commit and push all completed work to `origin/main`.
2. On PC, check `git status -sb` to confirm there are no uncommitted local changes.
3. Run `git pull origin main` and verify `git log -1 --oneline` matches the mobile push before continuing.

---

## 5. Conflict Prevention Rules
- **Never edit the same files simultaneously** on PC and mobile.
- **Always push** before switching devices; **always pull** before resuming.
- **Never force-push** (`git push --force` / `--force-with-lease`).
- **Never reset or discard uncommitted work** (`git reset --hard`, `git clean -fd`) to resolve a sync issue.
- If a divergence or merge conflict appears, stop immediately, inspect both histories (`git log --graph --oneline -10`), and resolve carefully without dropping work.

---

## 6. Local Credentials & Secrets Policy
GitHub synchronizes **source code, migrations, tests, and documentation ONLY** — never live credentials or local environment files.

Keep these configured separately on each machine/hosting environment (all protected by `.gitignore`):
- `apps/api/.dev.vars` (local Wrangler API secrets)
- `apps/admin/.env.local` (local Admin `NEXT_PUBLIC_*`)
- `apps/web/.env.local` (local Web `NEXT_PUBLIC_*`)
- `apps/mobile/.env.local` (local Expo `EXPO_PUBLIC_*`)
- Firebase service-account JSONs (`service-account*.json`, `firebase-admin*.json`)
- Cloudflare Worker secrets (configured via `wrangler secret put` in Cloudflare Dashboard/CLI)

> **Never commit** `.env`, `.env.local`, `.dev.vars`, private keys, database passwords/connection strings, API secrets, Cloudflare tokens, APKs, AABs, `node_modules`, `.next`, `dist`, or local backups.
