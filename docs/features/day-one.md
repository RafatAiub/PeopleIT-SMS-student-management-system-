# Day 1 in 10 minutes (quick start)

Item A of [plans/GAP_REVIEW_2026-12-20.md](../plans/GAP_REVIEW_2026-12-20.md). A new school admin should reach a first student, a first attendance and a first fee on day one, without setting up classes and subjects by hand.

## Flow

1. **Sign-up → quick start.** After self-serve sign-up (`ApplyInstitution.tsx`) the admin lands on `/onboarding/quick-start` instead of the dashboard. The page is also linked from the dashboard ("Set up your school in a few minutes" card, shown while the school has no classes and no students) and from the setup wizard (header button, the kind step and the classes step).
2. **Type.** School / Madrasa / Both / Coaching centre. Madrasa and Both turn on Madrasa mode (same rule as the T15 wizard step).
3. **Template.** The admin picks a variant (school: Play–Class 5, Class 6–10, Play–Class 10; madrasa: Alia or Qawmi/Hifz; coaching: one) and sees the classes, sections, subjects (Bangla names in Bangla mode), fee heads and session before confirming. An optional monthly tuition amount (Bangla digits and commas allowed) goes on the tuition head; other amounts start at 0.
4. **First student.** Add one student or import from Excel.
5. **First day.** Student → take attendance → collect a fee. Each ticks itself from real counts. On Free, fees are locked, so the fee step shows the 30-day trial / upgrade buttons (`PlanActions`). The dashboard keeps a "Your first day" card with the same three steps from the first student until attendance is taken and one fee collected.

The page opens on the right step: no classes → step 1, classes but no students → step 3, students → step 4.

## Backend

- `GET /api/v1/saas/quick-start` (SUPER_ADMIN, ADMIN): templates, the suggested template (from `Institution.institutionType`), counts (classes, sections, subjects, fee heads, active students, sessions, attendance rows, payments) and the session it would create.
- `POST /api/v1/saas/quick-start` `{ template, tuitionAmount? }`: applies the template in one transaction under a per-school advisory lock. It adds only what is missing (names compared ignoring case and spacing), so running it twice, or after the B044 starter data, never duplicates a class, subject or fee head. It creates the current session only when the school has none (Jan–Dec; from November it creates next year), the first branch if there is none, sections for new classes only, `SubjectOffering` rows (skipDuplicates) and sets `institutionType` only if empty. Every query is scoped by `institutionId`.
- Templates and the pure planner: `backend/src/modules/saas/quickStart.templates.ts`. Subject names match `prisma/seed_curriculum.ts`.
- The onboarding checklist now starts classes → sections → students (`onboarding.logic.ts`). `COACHING` was added to the institution types.

No schema change.

## Tests

- `backend/tests/dayone-quickstart-logic.test.ts` (planner, session year, type mapping), `backend/tests/dayone-quickstart-api.test.ts` (roles, validation, idempotency, tenancy), `backend/tests/saas-logic.test.ts` (checklist order).
- `frontend/src/pages/onboarding/__tests__/quickstart-logic.test.ts`: self-running; see the header for the esbuild command.

## Changing a template

Template keys live in both `quickStart.templates.ts` (backend) and `quickStart.logic.ts` (frontend `KIND_VARIANTS`); change both. Add any new labels to `frontend/src/i18n/bn.quickstart.ts`.
