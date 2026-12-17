# PeopleNIT SMS — school management SaaS (Bangladesh)

npm-workspaces monorepo: `backend/` (Express, TypeScript, Prisma 5, BullMQ/Redis) and `frontend/` (React, Vite, TypeScript, React Query).

## Read these first. Don't search the whole repo.
- **[docs/CODEMAP.md](docs/CODEMAP.md):** lists, for every feature, its backend folder, frontend page, database models, permission and tests. Use it before running Grep or Glob.
- **[docs/STATUS.md](docs/STATUS.md):** what's done, in progress, parked, and waiting on the owner.
- **[CHANGELOG.md](CHANGELOG.md):** what changed, newest first.
- **[docs/FLOWS.md](docs/FLOWS.md):** diagrams of which skill to use, the build and verify steps, the request checks, and both money flows. Update it when a flow changes.
- `docs/features/*.md`: how each recent feature works. `docs/plans/SAAS_PRODUCTION_PLAN.md`: the roadmap.

Whole-repo Glob and Grep can time out because of `node_modules`, so always give a specific path.

## Rules you must not break
- **`backend/.env` holds PRODUCTION values.**
  - Never run tests, migrations or seeds against it.
  - Never print its values.
  - Never commit it.
- **Run things locally with `scripts/dev-local.cmd sms_preview`** (this sets `SKIP_DOTENV=true`). Tests load `backend/tests/setup/env.ts` and never read `.env`.
- **Never `git push`** unless the owner asks in that message.
- **Tenancy:** scope every query by `institutionId`.
- **Text:** all UI text goes in English and Bangla (`frontend/src/i18n/bn.ts`).
- **Brand colours (since 2026-12-17):** ink `#0a0a0a` + red `#e5241d`. Buttons are ink pills (red `.btn-brand` / `variant="brand"` only for the single main call to action). Danger keeps `#dc2626` with an icon or label. Orange is retired; `node scripts/check-brand.cjs` must print "clean". Schools' own colours (site builder, print designs, ID cards) are untouched.
- **Schema changes:** make one additive migration per change:
  ```
  npx prisma migrate diff --from-schema-datamodel <old schema> --to-schema-datamodel prisma/schema.prisma --script
  ```
  Verify it by replaying all migrations on an empty database; the drift check must exit 0.
- **Tests:** never run the full jest suite. Run single files with `--runInBand`.
- **New school features** sit behind a module switch (`requireModule(key)` / `useModuleEnabled`) and a permission key in the T6 catalogue.

## How to work (owner wants speed)
- **Small change** (text, colour, a field, layout): edit directly. Check with `npx tsc --noEmit` in the workspace you touched. No agents, no worktree.
- **Money, schema, permissions or multi-layer change:** use a git worktree (`../sms-<track>`, with a real `npm install`) on its own branch. Then run the full checks: migration replay, `tsc` in both workspaces, `vite build`, and the related tests.
- **After every merged change:** add a line to `CHANGELOG.md`, update `docs/STATUS.md`, and update `docs/CODEMAP.md` if files moved or were added.
- **Superpowers method (owner's choice, 2026-12-17):** use the Superpowers skills for real work.
  - New feature or idea: `superpowers:brainstorming` first, then `superpowers:writing-plans` and `superpowers:executing-plans`.
  - Any bug or failing test: `superpowers:systematic-debugging` before changing code.
  - Code that has tests: `superpowers:test-driven-development`.
  - Before saying "done" or committing: `superpowers:verification-before-completion` (show the evidence).
  - Before merging a big change: `superpowers:requesting-code-review`.
  - Small text, colour or layout tweaks keep the fast path above; don't slow them down.
- UI polish: run `unslop:unslop` on screens that look generic.
- Stop the backend before running `prisma generate`. Otherwise Windows locks the DLL and it fails with EPERM.

## Team rules (more than one person or chat works here)
- **Secrets:** this GitHub repo is the public one. Never commit `.env`, `scripts/dev-local.secrets.cmd` or any real key. The local branch `private-with-env` contains `.env`: never push it. Test and preview deploys must never point at the production Neon database.
- **Parallel work:** each chat works in its own worktree and branch (`../sms-<track>`). Two branches that both add models will conflict at the end of `schema.prisma`. Keep both sides, then run `npx prisma validate`, because git can merge a closing `}` away. Give each migration a later timestamp than the newest one on `Habib`.
- **Databases for parallel work:** don't share one local database between chats. Use your own test database (`sms_test_<track>`) and verify database. Only `/verify` updates `sms_preview`.
- **Worktree clean-up on Windows:** never junction `node_modules` into a worktree. `git worktree remove --force` follows junctions and deletes the real `node_modules`.
- **MVP money decisions:** no paid bKash merchant gateway and no WhatsApp API yet. Payments are manual TrxID plus staff approval (see `docs/features/P1b-*.md`).
- **Hosting:** the owner's cPanel host is shared hosting, so Docker can't run there. The test site runs on Vercel (frontend) and Render (backend), with separate test Neon and Upstash.
- **Merging:** use the `/verify` skill to merge a branch into `Habib`. Push only when the owner asks.

## Commands
| Task | Command |
|---|---|
| Backend (local) | `scripts\dev-local.cmd sms_preview` → http://localhost:3001/health |
| Frontend | `cd frontend && npm run dev` → http://localhost:5173 |
| One test | `cd backend && set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test&& npx jest --runInBand tests/<file>.test.ts` |
| Type check | `npx tsc --noEmit` (in `backend` or `frontend`) |
| Local DB / Redis | Docker containers `sms_postgres` (port 5433) and `sms_redis` (port 6379). If Docker Desktop is closed, start it, then `docker start sms_postgres sms_redis` |
