# Pricing and plans (2026-12-19)

How PeopleNIT charges schools: a free plan for small schools, one paid plan priced per student, and a first month free.

Design: [superpowers/specs/2026-12-19-pricing-plans-design.md](../superpowers/specs/2026-12-19-pricing-plans-design.md). Plan: [superpowers/plans/2026-12-19-pricing-plans.md](../superpowers/plans/2026-12-19-pricing-plans.md).

## The price list

| Students | Per student, per month | Minimum bill |
|---|---|---|
| Under 100 | ৳30 | none |
| 100–299 | ৳20 | ৳3,000 |
| 300–499 | ৳15 | ৳6,000 |
| 500 and more | ৳10 | ৳7,500 |

- The monthly bill is students × rate, but never less than that row's minimum. Examples: 150 students = ৳3,000, 420 = ৳6,300, 1,000 = ৳10,000.
- A school with 0 students pays ৳0.
- The table is one row in the database (`PlatformPriceList`), not code. The owner can change it at any time.

## Two plans

| | Free | Paid (`standard`) |
|---|---|---|
| Students | up to 50 | no limit |
| What works | student records, classes, attendance, notices | everything |
| Locked | fees, exams and results, SMS, campaigns, AI, school website, student and parent sign-in, and the other paid modules | nothing |
| Bill | none | from the price list, every month |

Schools that existed before this change have no plan, or the `legacy` plan, so everything stays on for them. Nothing was backfilled.

## What the owner does

**Set prices.** Super Admin → Billing → **Price list**. Edit the rows (students from, rate, minimum), add or remove rows, and set the support phone and WhatsApp number. The preview on the right shows the bill for 50, 150, 400 and 800 students. Save. A broken table (rows out of order, first row not starting at 0, negative numbers) is refused with a message, and the old table stays.

**Approve a new school.** Super Admin → Applications → Approve opens "Choose a plan":
- **Paid, first month free** (default): every feature. Billing starts next month.
- **Paid from today**: every feature. This month is billed for the days left.
- **Free plan**: up to 50 students, records only.

**Upgrade a free school.** When a free school presses "Request upgrade", it appears on the Super Admin dashboard under **Upgrade requests**. Press **Upgrade to paid** (with or without "First month free"). Pressing it twice does nothing extra.

**See the money.** The top of the Super Admin dashboard shows: expected this month, overdue, paying schools, free schools, trials ending in 7 days, and open upgrade requests.

## What a free school sees

- Locked menu items carry a small lock. Opening one shows the upgrade page: what the feature does, "Your price for N students", "First month free", a red **Request upgrade** button (admins only), and Call and WhatsApp buttons with the numbers from the price list.
- Calling a locked API directly returns 402 (plan restriction). The server is the real lock; the menu locks are only a hint.
- Adding a 51st student is refused with the existing limit message.
- Students and parents cannot sign in. They see: "Your school is on the free plan, which does not include student and parent sign-in. Please contact your school."

## Front page

The public front page has a **Pricing** section (before the FAQ) built from the same price list: one row per price band, the free plan, a "How many students?" calculator, "First month free on any paid plan", the red "Book a demo" button and a WhatsApp link. If the price list cannot be loaded, the section is hidden.

## Going live

1. Apply migration `20261219100000_pricing_plans` (Render applies it on start).
2. In Super Admin → Billing → Price list, put in the real support phone and WhatsApp number. The seed has none.
3. Before deploying, check that production has no plan already using the slug `free` or `standard` (the migration attaches the locks by slug).

## Open decision

"First month free" is the calendar month the school is approved in. A school approved on the 28th gets only a few free days. Options: start billing the month after next when approved after a cut-off day (for example the 15th), or count 30 days from approval.

## Where the code is

- Backend: `backend/src/modules/platformBilling/` (`priceList.logic.ts`, `priceList.service.ts`, `planUpgrade.service.ts`, SLAB pricing in `platformBilling.logic.ts`); locks via `requireFeature` in the fees, exams, results, sites, campaigns, SMS and AI routers; portal sign-in block in `auth.service.ts`.
- Frontend: `components/saas/UpgradePage.tsx`, `PlanRouteGate.tsx`, `api/pricing.api.ts`, `lib/pricing.ts`, `pages/superadmin/billing/PriceListTab.tsx`, `pages/dashboards/PlatformMoneySummary.tsx`, `pages/public/landing/Pricing.tsx`.
- Tests: `backend/tests/pricing-logic`, `pricing-api`, `pricing-locks`, `pricing-upgrade`; `frontend/src/lib/__tests__/pricing.test.ts`.
