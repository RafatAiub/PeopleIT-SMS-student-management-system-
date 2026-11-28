---
name: verify
description: Merge a finished branch or worktree into Habib and prove it works. Covers the empty-database migration replay, the drift check, tsc, vite build and targeted tests, then updates the local preview database, restarts the backend, cleans up and updates the docs. Use after a feature agent or worktree finishes, or when the owner says "merge it".
argument-hint: "<branch name>"
---

# Merge and verify

Branch: $ARGUMENTS. Run each step and stop at the first failure. Show the owner only the result lines, never the full logs.

Run the commands from `D:\PeopleIT\PeopleIT-SMS-student-management-system-` in PowerShell, with `$env:SKIP_DOTENV='true'` set for every Prisma or test command.

1. **Merge:** `git merge --no-ff <branch> -m "Merge branch '<branch>' into Habib"`.
   - On conflicts: for `schema.prisma`, `bn.ts`, `Sidebar.tsx`, `Settings.tsx` or `App.tsx`, keep both sides.
   - Use an anchored, multiline regex on `^<<<<<<< |^=======$|^>>>>>>> `. Schema comments can contain "=======", so the anchors matter.
   - Run `npx prisma validate` afterwards.
2. **Migration replay on an empty database:**
   ```
   docker exec sms_postgres psql -U sms_user -d postgres -c "DROP DATABASE IF EXISTS sms_verify;" -c "CREATE DATABASE sms_verify;"
   ```
   Then in `backend`, with `DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_verify`:
   1. `npx prisma migrate deploy`
   2. `npx prisma migrate diff --from-url $env:DATABASE_URL --to-schema-datamodel prisma/schema.prisma --exit-code`. It must exit 0.
3. **Stop the backend** before generating, or Windows locks the DLL and you get EPERM. Kill the node processes whose command line matches the backend path or `ts-node`/`nodemon`, but leave `vite` running.
4. **Update the preview** (`DATABASE_URL=…/sms_preview`):
   - Run `migrate diff --from-url … --script` and look for `DROP`. If any appears, tell the owner what would be lost before going on.
   - Then run `npx prisma db push --skip-generate` and `npx prisma generate`.
5. **Type checks:** run `npx tsc --noEmit` in `backend` and in `frontend`, then `npx vite build` in `frontend`. Run the vite build only when frontend files changed.
6. **Tests:** run only the branch's `tests/<track>-*.test.ts`, plus the suites it touched, with `--runInBand` against a migrated local test database. Never the full suite.
7. **Restart the backend:**
   ```powershell
   Start-Process cmd.exe -WindowStyle Minimized -ArgumentList "/c `"`"$root\scripts\dev-local.cmd`" sms_preview > `"$env:TEMP\peoplenit-backend.log`" 2>&1`""
   ```
   Then check that `GET http://localhost:3001/health` returns 200.
8. **Clean up:** `git worktree remove ../sms-<track> --force`, then `git branch -d <branch>`, then `git worktree prune`.
   - If the folder is left behind, check that `node_modules` is not a junction (LinkType empty) before deleting it.
9. **Update the docs:**
   1. Move the item from "In progress" to done in `docs/STATUS.md`.
   2. Add the change to `CHANGELOG.md`, under today's date with the commit hash.
   3. Add new files and routes to `docs/CODEMAP.md`.
   4. Commit with `docs: record <track> merge`. Never push.
10. **Report to the owner** in about 6 lines: the checks passed (with counts), what's new, how to try it (URL plus login), and one thing for them to check.
