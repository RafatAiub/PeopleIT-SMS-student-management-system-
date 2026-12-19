# Pricing and Plans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sell PeopleNIT with a free plan (≤50 students, records only), an editable per-student price list (৳30/20/15/10 with plan minimums), a first-month-free paid trial chosen at approval, an upgrade page and request flow, a front-page pricing section and a super-admin money summary.

**Architecture:** Reuse what exists.
- Platform billing gets a `SLAB` pricing model whose rate and minimum come from a singleton `PlatformPriceList`.
- Feature locks use the existing entitlements (Plan → PlanFeature → `requireFeature` / `checkLimit` / `FeatureGate`) with two seeded plans, `free` and `standard`.
- Approval provisions one of the two.

**Tech Stack:** Express + TypeScript + Prisma 5 (backend), React + Vite + React Query + Tailwind v4 (frontend), Jest + supertest.

**Spec:** `docs/superpowers/specs/2026-12-19-pricing-plans-design.md`

## Global Constraints

- Work in the worktree `../sms-pricing` on branch `feat/pricing-plans`, with a real `npm install` (never junction `node_modules`).
- Never touch `backend/.env`.
- Tests run against `postgresql://sms_user:sms_pass@localhost:5433/sms_test_pricing` (create it), single files with `--runInBand`.
- Price table seed:
  - `[{minStudents:0,rate:30,minimum:0},{minStudents:100,rate:20,minimum:3000},{minStudents:300,rate:15,minimum:6000},{minStudents:500,rate:10,minimum:7500}]`
  - Free plan `studentCap` 50.
- Money inside logic is integer paisa, as in `platformBilling.logic.ts`.
- One additive migration, timestamp `20261219100000_pricing_plans`. Verify it by replaying all migrations on an empty DB, and the drift check must exit 0.
- Every school-scoped query is filtered by `institutionId`; cross-tenant endpoints are SUPER_ADMIN only.
- All UI text goes through `t()` with Bangla in a new `frontend/src/i18n/bn.pricing.ts` registered in `i18n/index.ts` like the other `bn.*.ts` files.
- Brand: ink pills; red `variant="brand"` / `.btn-brand` only for the one main call to action per screen; `node scripts/check-brand.cjs` prints "clean".
- Existing schools are untouched: no plan or the `legacy` plan → everything on. No backfill.

## Review Focus

1. **A free school calls a locked API directly** (e.g. `POST /api/v1/fees/...` with a valid token). Expect 403 `FEATURE_NOT_AVAILABLE` (whatever `requireFeature` returns), never 200. Pinned in Task 4.
2. **Free school at exactly 50 students adds one more.** Expect the existing limit error; at 49 the add works. Pinned in Task 4.
3. **The super-admin saves a broken price table** (unsorted, duplicate `minStudents`, first slab not 0, negative rate). Expect 400 and the old table kept. Pinned in Task 3.
4. **A legacy school with no plan after deploy** still opens fees/results/SMS. Pinned in Task 4.
5. **Upgrade-to-paid pressed twice** creates one billing profile and one subscription, not two. Pinned in Task 5.

---

### Task 1: Price list logic

**Files:**
- Create: `backend/src/modules/platformBilling/priceList.logic.ts`
- Modify: `backend/src/modules/platformBilling/platformBilling.logic.ts` (`PricingModel`, `PricingProfile`, `computeInvoiceAmounts`)
- Test: `backend/tests/pricing-logic.test.ts`

**Interfaces:**
- Produces:
  - `interface PriceSlab { minStudents: number; rate: number; minimum: number }` (taka)
  - `DEFAULT_SLABS: PriceSlab[]` (the seed table above)
  - `validateSlabs(input: unknown): PriceSlab[]`, which throws `Error` with a readable message when invalid
  - `slabFor(slabs: PriceSlab[], students: number): PriceSlab`
  - `priceForStudents(slabs: PriceSlab[], students: number): { slab: PriceSlab; base: number; total: number }` (taka, `total = max(base, minimum)`)
- `PricingModel` becomes `'FLAT' | 'PER_STUDENT' | 'SLAB'`.
- `computeInvoiceAmounts(profile, period, studentCount, slabs?: PriceSlab[])`: for `SLAB` it uses `slabFor` to set the rate and minimum, then the same BASE + MINIMUM lines as PER_STUDENT. The BASE description is `Active students on the 1st × ৳<rate> (<range> plan), <period label>`. It throws if `slabs` is missing for SLAB.

- [ ] **Step 1: Write failing tests** in `pricing-logic.test.ts`:
  - `priceForStudents(DEFAULT_SLABS, n).total` is:

    | n | total |
    |---|---|
    | 0 | 0 |
    | 49 | 1470 |
    | 99 | 2970 |
    | 100 | 3000 |
    | 150 | 3000 |
    | 299 | 5980 |
    | 300 | 6000 |
    | 400 | 6000 |
    | 499 | 7485 |
    | 500 | 7500 |
    | 750 | 7500 |
    | 1000 | 10000 |
    | 5000 | 50000 |

  - Monotonic: for n in 0..2000, `total(n+1) >= total(n)`.
  - `validateSlabs` throws for:
    - `[]`
    - a first slab with `minStudents` 50
    - unsorted input
    - a duplicate `minStudents`
    - a negative rate
    - a non-number
  - `validateSlabs` returns a sorted copy for valid input.
  - `computeInvoiceAmounts({...profile, pricingModel:'SLAB'}, period, 120, DEFAULT_SLABS)` gives `totalPaisa === 300000` and a MINIMUM line of 60000 paisa.
  - With `freeMonths:1`, month 0 gives `totalPaisa 0` and `free true`.
- [ ] **Step 2:** Run `npx jest --runInBand tests/pricing-logic.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `priceList.logic.ts` and the SLAB branch.
- [ ] **Step 4:** Run the same command, plus `npx jest --runInBand tests/p1-platform-billing-logic.test.ts`. Expected: both PASS.
- [ ] **Step 5:** Commit: `feat(pricing): slab price list logic and SLAB invoice pricing`.

### Task 2: Schema, migration and seed

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: `backend/prisma/migrations/20261219100000_pricing_plans/migration.sql`
- Modify: `backend/src/modules/saas/entitlements.logic.ts` (`FEATURE_CATALOG`)

**Interfaces:**
- Produces Prisma models:
  - `PlatformPriceList { id String @id @default("default"); slabs Json; supportPhone String?; supportWhatsapp String?; updatedById String?; updatedAt DateTime @updatedAt; createdAt DateTime @default(now()) }`
  - `PlanUpgradeRequest { id cuid; institutionId (relation, onDelete Cascade); requestedById String; note String? @db.Text; status PlanUpgradeStatus @default(OPEN); handledById String?; handledAt DateTime?; createdAt; @@index([institutionId]); @@index([status]) }`
  - `enum PlanUpgradeStatus { OPEN DONE DISMISSED }`
  - `SLAB` added to `PlatformPricingModel`
- `FEATURE_CATALOG` gains:
  - `fees: 'Fees & billing'`
  - `exams: 'Exams & results'`
  - `website: 'School website'`
  - `parent_portal: 'Student & parent portal'`
- The migration SQL (generated with `prisma migrate diff`, then hand-appended seed) also:
  - inserts the `PlatformPriceList` default row with the seed JSON;
  - inserts `FeatureFlag` rows (`defaultEnabled true`) for the 4 new keys, `ON CONFLICT DO NOTHING`;
  - inserts `FeatureFlag` rows for any of the free-plan keys missing from the table, also `ON CONFLICT DO NOTHING`. Check how existing flags are seeded first; PlanFeature has an FK to `FeatureFlag.key`.
  - inserts Plan `free` (name "Free", `studentCap` 50, `displayOrder` 0) and Plan `standard` (name "Standard", `studentCap` null, `displayOrder` 1), `ON CONFLICT (slug) DO NOTHING`;
  - inserts PlanFeature rows with `enabled=false` for `free` × the spec's free-plan locked list.

- [ ] **Step 1:** Edit the schema. Generate the SQL:

  ```
  npx prisma migrate diff --from-schema-datamodel <copy of old schema> --to-schema-datamodel prisma/schema.prisma --script
  ```

  Append the seed SQL.
- [ ] **Step 2:** Replay on an empty DB:

  ```
  set DATABASE_URL=...sms_test_pricing_empty&& npx prisma migrate reset --force --skip-seed
  npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --exit-code --shadow-database-url <another empty db>
  ```

  Expected: reset succeeds; diff exits 0.
- [ ] **Step 3:** Run `npx prisma generate`, then `npx tsc --noEmit`. Expected: exit 0.
- [ ] **Step 4:** Commit: `feat(pricing): price list, upgrade requests, free and standard plans (migration)`.

### Task 3: Price list service and endpoints

**Files:**
- Create: `backend/src/modules/platformBilling/priceList.service.ts`
- Modify:
  - `platformBilling.routes.ts` (SUPER_ADMIN `GET`/`PUT /billing/platform-admin/price-list`)
  - `platformBilling.dto.ts` (accept `SLAB`; for SLAB, `flatAmount` and `perStudentRate` are not required)
  - `platformBilling.service.ts` (invoice generation and the profile estimate pass `await getSlabs()` to `computeInvoiceAmounts`)
- Create: `backend/src/modules/platformBilling/publicPricing.routes.ts`, mounted at `/api/v1/public/pricing` in `src/app.ts`, with no auth
- Test: `backend/tests/pricing-api.test.ts`

**Interfaces:**
- Consumes: Task 1 `validateSlabs`, `DEFAULT_SLABS`.
- Produces:
  - `getPriceList(): Promise<{ slabs: PriceSlab[]; supportPhone: string|null; supportWhatsapp: string|null; freeStudentCap: number }>`. `freeStudentCap` is the `free` plan's `studentCap`, else 50. Falls back to `DEFAULT_SLABS` if the row is missing.
  - `getSlabs(): Promise<PriceSlab[]>`
  - `updatePriceList(input, actorId)`, audit-logged as `PLATFORM_PRICE_LIST_UPDATE` with old/new.
  - `GET /api/v1/public/pricing` → `{ data: getPriceList() }`.

- [ ] **Step 1:** Write the failing API tests:
  - the public GET returns 4 slabs and `freeStudentCap 50` without a token;
  - SUPER_ADMIN PUT with valid slabs → 200 and the public GET shows the new rate;
  - PUT with an unsorted / duplicate / first≠0 table → 400 and the table is unchanged (Review Focus 3);
  - ADMIN PUT → 403;
  - a school with a SLAB profile and 120 active students: generate this month's invoice → total 3000.
- [ ] **Step 2:** Run `npx jest --runInBand tests/pricing-api.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run that file and `tests/p1-platform-billing.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(pricing): editable price list, public pricing endpoint, SLAB billing profiles`.

### Task 4: Server-side feature locks

**Files:**
- Modify: the fee, fee-dues, fee-setup, exams, results, sites (builder, not `public/sites`), campaigns, sms-credits (school routes only, not `gateway`/`dlr`/`admin`) and ai routers. Add `router.use(requireFeature('<key>'))` right after each router's existing authenticate/tenant middleware.
  - Keys: fees routers → `fees`; exams/results → `exams`; sites → `website`; campaigns → `campaigns`; sms-credits → `sms`; ai → `ai`.
  - Read `entitlements.middleware.ts` first: `requireFeature` needs `req.user`, so it must come after auth.
  - If a router has no router-level auth line, add the guard per route group instead.
- Modify: `backend/src/modules/auth/auth.service.ts` `login`. After the user and institution are resolved, a STUDENT or GUARDIAN user whose institution has `parent_portal` disabled (`isFeatureEnabled(institutionId,'parent_portal')`) gets `AppError(402, 'Your school is on the free plan. Student and parent sign-in is not included. Please contact your school.', 'PLAN_FEATURE_LOCKED')`.
- Test: `backend/tests/pricing-locks.test.ts`

**Interfaces:**
- Consumes: Task 2 plans and flags.
- Produces: a helper in the test file only. It puts a fixture school on the `free` plan (`subscription.upsert` with the `free` planId, status ACTIVE) and calls the entitlement cache invalidation that `entitlements.service.ts` exports (use its existing name).

- [ ] **Step 1:** Write failing tests. For a fixture school on `free`:
  - ADMIN `GET /api/v1/fees` returns 403 (Review Focus 1);
  - `GET /api/v1/exams`, `/api/v1/results`, `/api/v1/campaigns`, `/api/v1/ai/...` (pick an existing GET route in `ai.routes.ts`) and `/api/v1/sites` are all 403;
  - `GET /api/v1/students` is 200 and attendance GET is 200;
  - with 49 active students, adding one → 201; at 50 → the limit error status `checkLimit` uses (Review Focus 2);
  - STUDENT login → 402 `PLAN_FEATURE_LOCKED`;
  - a second fixture school with no subscription: fees GET is 200 (Review Focus 4).
- [ ] **Step 2:** Run `npx jest --runInBand tests/pricing-locks.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the guards and the login check.
- [ ] **Step 4:** Run `pricing-locks`, `p1-platform-billing`, `saas-logic` and one existing fees test (`ls tests | grep -i fee` and pick the main one). Expected: all PASS.
- [ ] **Step 5:** Commit: `feat(pricing): lock fees, exams, website, SMS, campaigns, AI and portal sign-in by plan`.

### Task 5: Plan choice at approval, upgrade requests, upgrade-to-paid, money summary

**Files:**
- Modify: `backend/src/modules/institution/institution.service.ts` `provisionInstitutionAndAdmin`. New optional field `planChoice?: 'FREE' | 'PAID_TRIAL' | 'PAID'`.
  - When omitted, keep today's 14-day trial (old callers and tests).
  - When set:
    - FREE → Subscription `free` ACTIVE, `trialEndsAt` null, no billing profile;
    - PAID_TRIAL → Subscription `standard` ACTIVE plus a billing profile `{pricingModel:'SLAB', billingStartMonth: current Dhaka period, firstMonthMode:'FREE', freeMonths:1, dueDay:10}`;
    - PAID → the same with `firstMonthMode:'PRORATE'`, `freeMonths:0`, `serviceStartDate` today.
  - All inside the existing transaction.
- Modify: the approve DTO + controller in `institution-application` and the create-institution DTO, to accept `planChoice`.
- Create: `backend/src/modules/platformBilling/planUpgrade.service.ts` and routes:
  - `POST /api/v1/billing/upgrade-requests` (ADMIN of the school). Creates an OPEN request (at most one OPEN per school; returns the existing one) and notifies SUPER_ADMIN users in-app. Use the notifications service's create helper; if it can't target platform users, skip notifying and record a ledger ruling.
  - `GET /api/v1/billing/platform-admin/upgrade-requests?status=OPEN` (SUPER_ADMIN).
  - `POST /api/v1/billing/platform-admin/institutions/:id/upgrade` (SUPER_ADMIN, body `{ firstMonthFree: boolean }`). In one transaction it moves the subscription to `standard` ACTIVE, upserts the SLAB billing profile (an existing profile is updated, not duplicated), and marks OPEN requests DONE. Idempotent (Review Focus 5). Audit-logged as `PLAN_UPGRADE`.
  - `GET /api/v1/billing/platform-admin/summary` (SUPER_ADMIN) → `{ payingSchools, freeSchools, trialsEndingSoon, expectedThisMonth, overdueAmount, openUpgradeRequests }`.
    - paying = active billing profiles with `pricingModel` ≠ null and a non-free current invoice;
    - free = subscription on `free`;
    - trialsEndingSoon = profiles whose free month ends within 7 days;
    - expected = sum of `totalPaisa` of this period's invoices;
    - overdue = sum due of OVERDUE invoices;
    - all amounts in taka.
- Test: `backend/tests/pricing-upgrade.test.ts`

- [ ] **Step 1:** Write failing tests:
  - provision with FREE → the free subscription and no profile;
  - provision with PAID_TRIAL → a SLAB profile with `freeMonths 1`, and this month's generated invoice is WAIVED;
  - ADMIN upgrade request twice → one OPEN row;
  - SUPER_ADMIN upgrade twice → one profile, the subscription is on `standard`, the request is DONE, and fees GET is now 200;
  - the summary counts one free and one paying school in a fresh fixture setup (assert ≥ rather than exact counts, since the test DB is shared);
  - ADMIN calling the summary → 403.
- [ ] **Step 2:** Run `npx jest --runInBand tests/pricing-upgrade.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run that file plus the existing institution-application test file (`ls tests | grep -i applic`). Expected: PASS.
- [ ] **Step 5:** Commit: `feat(pricing): plan choice at approval, upgrade requests, one-click upgrade, money summary`.

### Task 6: Upgrade page, menu locks and plan choice in the school app

**Files:**
- Create: `frontend/src/api/pricing.api.ts`, with hooks:
  - `usePublicPricing()`
  - `useRequestUpgrade()`
  - `usePriceList()` / `useSavePriceList()`
  - `useUpgradeRequests()`
  - `useUpgradeInstitution()`
  - `usePlatformSummary()`
  - plus `priceForStudents` (copy of the Task 1 function, same tests' numbers, in `frontend/src/lib/pricing.ts`)
- Create: `frontend/src/components/saas/UpgradePage.tsx`. It shows:
  - the feature's label;
  - one line on what it unlocks;
  - "Your price: ৳X / month for N students" (N = active students from entitlements usage);
  - "First month free";
  - for ADMIN, the "Request upgrade" button (`variant="brand"`), which shows "Request sent, we will call you" after success;
  - phone (`tel:`) and WhatsApp (`https://wa.me/<digits>`) buttons when set.
  - Other roles see "Ask your school admin to upgrade."
- Modify: `FeatureGate.tsx`, so the default locked view renders `UpgradePage`.
- Modify: `App.tsx`, wrapping route elements:
  - `/fees*` → `fees`
  - `/exams*`, `/results*` → `exams`
  - `/website-builder` → `website`
  - `/communication/campaigns` → `campaigns`
  - `/sms` → `sms`
  - `/ai*` → `ai`
- Modify: `Sidebar.tsx`.
  - Add an optional `feature?: string` to nav items; set it on the entries for those routes.
  - Show a 14px `Lock` icon (lucide, `text-[var(--fg-sidebar-muted)]`) after the label when `useEntitlements().isEnabled(feature)` is false.
  - Locked items still navigate.
- Modify: `frontend/src/pages/superadmin/InstitutionApplications.tsx` (approve dialog) and the super-admin create-institution form. Add a required radio, default `PAID_TRIAL`:
  - "Free plan (up to 50 students)"
  - "Paid, first month free"
  - "Paid from today"
- Modify: `frontend/src/i18n/bn.pricing.ts` (new) + `i18n/index.ts`.

- [ ] **Step 1:** Add the `lib/pricing.ts` test as `frontend/src/lib/__tests__/pricing.test.ts`, with the same total table as Task 1, if the frontend has a test runner (check `package.json` for vitest). Otherwise record a ruling and rely on Task 1's backend tests.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** Run `npx tsc --noEmit` and `npx vite build` in `frontend`, then `node scripts/check-brand.cjs`. Expected: exit 0, exit 0, "check-brand: clean".
- [ ] **Step 4:** Browser check against the worktree backend with a free fixture school:
  - the sidebar shows locks;
  - /fees shows the upgrade page with the price and the WhatsApp button;
  - "Request upgrade" shows the confirmation;
  - Bangla mode shows Bangla.
- [ ] **Step 5:** Commit: `feat(pricing): upgrade page, menu locks, plan choice at approval`.

### Task 7: Super-admin price list editor and money summary

**Files:**
- Create: `frontend/src/pages/superadmin/billing/PriceListTab.tsx`, a tab in `SubscriptionBillingPortal.tsx`. It has:
  - an editable table of slabs (from-students, rate, minimum; add/remove row);
  - support phone and WhatsApp fields;
  - a live preview of the monthly price for 50 / 150 / 400 / 800 students;
  - Save. Server 400 messages show inline.
- Create: `frontend/src/pages/dashboards/PlatformMoneySummary.tsx`, rendered at the top of `SuperAdminDashboard.tsx`. It shows:
  - six stat cards from `usePlatformSummary()`;
  - below them, the open upgrade requests list: school, requested by, date, note, and an "Upgrade to paid" button with a "first month free" checkbox → `useUpgradeInstitution()`, then invalidate the summary.
- Bangla strings in `bn.pricing.ts`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run tsc, vite build and check-brand. Expected: all clean.
- [ ] **Step 3:** Browser check:
  - edit a rate and see the public pricing change;
  - upgrade the free fixture school from the dashboard;
  - its /fees now opens.
- [ ] **Step 4:** Commit: `feat(pricing): super-admin price list editor and money summary`.

### Task 8: Front-page pricing section

**Files:**
- Create: `frontend/src/pages/public/landing/Pricing.tsx`, section `id="pricing"`. Use kit components (`SectionHead`, `Eyebrow`, `PrimaryButton`).
  - A free card: "Free · up to 50 students · records, classes, attendance, notices".
  - Paid cards, one per slab: "Under 100 students ৳30", "100–299 ৳20 · from ৳3,000", and so on, built from the data, not hard-coded.
  - A calculator: a number input "How many students?" → "৳X per month", from `priceForStudents`.
  - A line: "First month free on any paid plan".
  - The one red CTA "Book a demo" (existing target), plus a WhatsApp link when set.
  - Hidden entirely when `usePublicPricing()` errors or is loading longer than the page.
- Modify: `Landing.tsx` places it before the FAQ and adds "Pricing" to the nav pills. Add the Bangla keys to `bn.landing.ts` under `// pricing`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run tsc, vite build and check-brand. Expected: all clean.
- [ ] **Step 3:** Playwright/browser check at 1440 and 390, English and Bangla:
  - the calculator shows ৳3,000 for 150 and ৳10,000 for 1000;
  - no horizontal scroll;
  - 0 console errors.
- [ ] **Step 4:** Commit: `feat(site): pricing section with student calculator`.

### Task 9: Docs

- [ ] **Step 1:** Write `docs/features/pricing-plans.md` (how the owner sets prices, approves Free/Paid and upgrades a school).
- [ ] **Step 2:** Add a CHANGELOG line.
- [ ] **Step 3:** Update the STATUS.md Done row.
- [ ] **Step 4:** Add CODEMAP rows for the new files.
- [ ] **Step 5:** Commit: `docs: pricing and plans`.

## Final checks (before review)

- Replay all migrations on an empty DB and run the drift check: exit 0.
- `npx tsc --noEmit` in backend and frontend: exit 0. `npx vite build`: exit 0. check-brand: clean.
- Run each of `pricing-logic`, `pricing-api`, `pricing-locks`, `pricing-upgrade`, `p1-platform-billing`, `p1-platform-billing-logic` and `saas-logic` with `--runInBand`: all pass.
