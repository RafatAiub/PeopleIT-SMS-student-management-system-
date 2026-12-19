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

## Self-serve sign-up, 30-day trial and pay-on-trust (2026-12-20)

Schools no longer wait for PeopleNIT. Design: `docs/superpowers/specs/2026-12-20-self-serve-signup-design.md`.

1. **Sign up.** The front page's "Start 30-day free trial" (or "Start on the Free plan") opens `/signup`: school name, EIIN (optional), admin name, email, mobile, password, captcha. The trial box is ticked unless the link says `?plan=free`. An EIIN or email already in use is refused with a clear message. Limit: 5 sign-up forms per 15 minutes per IP.
   - **Email code (2026-12-20, design `docs/superpowers/specs/2026-12-20-signup-email-code-design.md`).** The form is kept as a `PendingSignup` (password and code stored only as hashes) and a 6-digit code is emailed (English + Bangla). The school, admin and trial are created only when the right code is entered at `POST /institution-applications/signup/verify`. A code lasts 10 minutes and allows 5 tries; `POST /signup/resend` sends a new one once a minute. Code checks have their own limit (30 per 15 minutes per IP). Waiting sign-ups older than 24 hours are removed. With email switched off (local demo mode only) the code is written to the server log.
   - **No EIIN.** Coaching centres leave EIIN blank and get a generated 8-digit school code starting with 9 (real EIINs are 6 digits), shown once after sign-up. Sign-in works with email and password alone.
2. **Trial.** "Start 30-day free trial" (sign-up form, upgrade page, Billing page) works once per school and unlocks every feature immediately. The trial is **30 days from the day it starts** (Dhaka calendar); this replaces the old "first calendar month free" open decision.
3. **Banner.** While the trial runs, admins see a black line "Free trial: N days left"; in the last 5 days it adds "First bill about ৳X on <date>".
4. **First bill.** Made on the trial-end day, priced from the price list for the active students, due 7 days later.
5. **Paying.** bKash, Nagad, Rocket or **bank transfer** (new; bank details in Super Admin → Manual verifications → Settings) with the transaction ID or bank reference. Paying keeps or switches access on at once; the bill reads "Paid, being checked".
6. **Not paying.** The day after the due date passes unpaid (and no transaction ID is waiting), the daily billing job moves the school to Free. Data is kept; paid features lock. A school that never paid anything has its trial bill cancelled ("Trial ended without payment"). Paying later switches everything back on.
7. **Owner review.** Super Admin → Manual verifications: **Received** credits the bill; **Not received** tells the school why, and if the bill is overdue drops it to Free at once.

## Where the code is

- Backend: `backend/src/modules/platformBilling/` (`priceList.logic.ts`, `priceList.service.ts`, `planUpgrade.service.ts`, SLAB pricing in `platformBilling.logic.ts`); locks via `requireFeature` in the fees, exams, results, sites, campaigns, SMS and AI routers; portal sign-in block in `auth.service.ts`.
- Frontend: `components/saas/UpgradePage.tsx`, `PlanRouteGate.tsx`, `api/pricing.api.ts`, `lib/pricing.ts`, `pages/superadmin/billing/PriceListTab.tsx`, `pages/dashboards/PlatformMoneySummary.tsx`, `pages/public/landing/Pricing.tsx`.
- Tests: `backend/tests/pricing-logic`, `pricing-api`, `pricing-locks`, `pricing-upgrade`; `frontend/src/lib/__tests__/pricing.test.ts`.
