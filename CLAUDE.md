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
- **Brand colours:** orange `#f57722` never carries white text; buttons use `#c2550a`.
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
- Stop the backend before running `prisma generate`. Otherwise Windows locks the DLL and it fails with EPERM.

## Commands
| Task | Command |
|---|---|
| Backend (local) | `scripts\dev-local.cmd sms_preview` → http://localhost:3001/health |
| Frontend | `cd frontend && npm run dev` → http://localhost:5173 |
| One test | `cd backend && set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test&& npx jest --runInBand tests/<file>.test.ts` |
| Type check | `npx tsc --noEmit` (in `backend` or `frontend`) |
| Local DB / Redis | Docker containers `sms_postgres` (port 5433) and `sms_redis` (port 6379) |
