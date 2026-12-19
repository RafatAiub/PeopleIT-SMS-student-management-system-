# Pricing and plans: free plan, standard price list, trial, upgrade (design)

Date: 2026-12-19. Owner: Habib. Status: approved in chat (owner: "go"; upgrade page with phone + WhatsApp).

## Why

The owner has earned nothing in a year and wants to sell PeopleNIT now. Schools need a clear price, a free way in, and a short trial. Today:
- no price is set anywhere;
- every new school gets a 14-day trial and then turns read-only;
- core parts of the app (fees, results, SMS, AI, website, parent portal) can't be locked per plan.

## Decisions taken by the owner

| Item | Decision |
|---|---|
| Paid price per student per month (rate picked by the school's active students on the 1st) | under 100: ৳30 · 100–299: ৳20, minimum ৳3,000 · 300–499: ৳15, minimum ৳6,000 · 500 and up: ৳10, minimum ৳7,500 |
| Why minimums | Without them the bill drops when a school crosses 100/300/500 (99 = ৳2,970, 100 = ৳2,000). The owner chose "minimum per plan" over tax-style pricing. |
| Free plan | Up to 50 students, records only |
| Trial | Any paid plan: first month free if the school wants it |
| Locked feature | Opens an upgrade page that pushes the school to upgrade, and shows the owner's phone and WhatsApp for help |

## Goals

1. A new **Standard price list** pricing option in platform billing that picks rate and minimum from the student count. The super-admin edits the table, so later price changes need no code.
2. A **Free plan** (up to 50 students) that blocks the paid parts on the server. Menu items show a lock, and locked pages show the upgrade page.
3. At **approval**, the owner picks *Free* or *Paid, first month free*. This replaces the automatic 14-day trial for new schools.
4. **Upgrade request**: a free school presses "Request upgrade". The owner sees it in super-admin and upgrades the school in one click (plan + billing profile).
5. **Front-page pricing section** with a student-count price calculator, in English and Bangla.
6. **Super-admin money summary**: paying schools, free schools, trials ending this week, expected this month, overdue.

## Non-goals

- Online card or bKash payment of the platform bill (manual TrxID payment stays, see P1b).
- Changing schools that already exist on production: they keep their current plan and billing.
- Yearly plans and coupons.

## Anti-goals (a failure even if it "works")

- A free school can reach a paid feature through the API (hiding the menu is not enough).
- A school's bill goes down when it gains students.
- An existing paying or legacy school suddenly loses features.
- Prices hard-coded in several places so they disagree (front page vs invoices).

## Approaches considered

| Approach | Trade-off | Picked |
|---|---|---|
| A. Reuse what exists: a new `SLAB` pricing model in platform billing, plus a seeded `free` and `standard` Plan using the existing entitlements (PlanFeature, `requireFeature`, `checkLimit`, `FeatureGate`) | Small and additive; one source of truth for features; super-admin Plans tab already edits plan features | **Yes** |
| B. A new "package" system separate from Plan/Subscription | Clean slate, but duplicates entitlements and access logic. High risk. | No |
| C. Put the free school on per-student billing at ৳0 and gate features by billing profile | Mixes billing with feature access; no student cap | No |

## Design

### Price list (backend)
- Add `SLAB` to the `PlatformPricingModel` enum.
- New singleton `PlatformPriceList` (`id = "default"`) holds:
  - `slabs` (JSON array of `{ minStudents, rate, minimum }`, sorted)
  - `supportPhone` and `supportWhatsapp`
  - `freeStudentCap` (display only; the real cap is the Free plan's `studentCap`)
  - `updatedById`
- Seeded by the migration with the owner's numbers.
- `computeInvoiceAmounts` takes the slab table for `SLAB` profiles:
  - pick the last slab whose `minStudents` ≤ count;
  - base = count × rate, then the minimum line exactly as PER_STUDENT does.
  - The invoice line says which slab was used.
- Pure function `priceForStudents(slabs, count)` is shared by invoices, the public price endpoint and the super-admin estimate.
- `GET /public/pricing` (no login) returns slabs, free cap, support phone/WhatsApp. `PUT /billing/platform-admin/price-list` (SUPER_ADMIN) edits them, audit-logged.

### Plans and feature locks
- New feature keys in `FEATURE_CATALOG`: `fees`, `exams` (exams, marks, results, report cards), `website`, `parent_portal`.
- Migration seeds two plans:
  - **`free`**: `studentCap` 50. PlanFeature rows disable: fees, exams, sms, campaigns, ai, website, parent_portal, online_payments, admissions_crm, analytics, library, transport, hr, inventory, qr_attendance, api_access, multi_branch, data_tools, islamic.donations, islamic.character, islamic.hifz, appointments, mailbox, tutor_payouts, website_remove_branding.
  - **`standard`**: no PlanFeature rows, so everything is on.
- The owner can change either plan later in Super-admin → Billing → Plans.
- Server locks: `requireFeature(key)` on the fees, exams/results, website builder, SMS/campaigns and AI route groups. The other keys already have guards or module switches.
- Student and guardian sign-in on a school without `parent_portal` returns 402 `PLAN_FEATURE_LOCKED`, with a message telling them to ask the school.
- Front end:
  - Sidebar entries that map to a locked feature show a small lock icon and still open.
  - The page is wrapped in `FeatureGate`, which shows the **upgrade page**: what the feature does, the school's monthly price from the price list for its student count, a "Request upgrade" button (ADMIN only), and the owner's phone and WhatsApp (`wa.me` link) when set.
- Existing schools are not touched:
  - no plan or the legacy plan resolves to "everything on";
  - schools with a billing profile keep it.

### Approval, trial and upgrade
- The approval dialog (and super-admin "create institution") gets a choice:
  - **Free plan**: a Subscription on `free` with status ACTIVE and no end date, and no billing profile.
  - **Paid, first month free**: a Subscription on `standard` (ACTIVE) plus an `InstitutionBillingProfile`:
    - `pricingModel = SLAB`
    - `billingStartMonth` = this month
    - `firstMonthMode = FREE`, `freeMonths = 1`
    - due day 10
  - **Paid, no free month**: the same profile with `firstMonthMode = PRORATE`, `freeMonths = 0`.
- The automatic 14-day legacy trial is no longer created for these choices.
- **Request upgrade** (school ADMIN) records a `PlanUpgradeRequest` (institution, requester, note, status OPEN/DONE/DISMISSED) and notifies SUPER_ADMIN users in-app.
- Super-admin sees open requests in the money summary, with **Upgrade to paid** = the "Paid" setup above in one transaction, audit-logged.

### Front page
- A new section `landing/Pricing.tsx` between the features and the FAQ. It shows:
  - the free card;
  - the four rates;
  - a number input "How many students?" with the monthly price, from `priceForStudents` on the `/public/pricing` data;
  - "First month free";
  - the main call to action.
- It is bilingual.
- If the endpoint fails, the section is hidden, so a wrong price is never shown.

### Super-admin money summary
- A card row at the top of the super-admin dashboard:
  - paying schools;
  - free schools;
  - trials ending in 7 days;
  - expected this month (sum of this month's platform invoices);
  - overdue amount;
  - open upgrade requests (with links).
- Data comes from one endpoint `GET /billing/platform-admin/summary`.

## Constraints

- Every query is scoped by `institutionId`, except super-admin cross-tenant ones, which stay behind SUPER_ADMIN.
- One additive migration (enum value, two tables, seed rows), verified by replaying all migrations on an empty database plus the drift check.
- All UI text is in English and Bangla.
- Brand rules: ink pills, red only for the one main call to action. `check-brand` stays clean.
- Money in paisa integers inside logic, as in P1.
- Tests: unit tests for `priceForStudents` (every boundary: 0, 49, 50, 99, 100, 299, 300, 499, 500, 1,000, 5,000) and the SLAB invoice. API tests for: a free school blocked from fees/exams/SMS, the student cap at 50, student login blocked, an upgrade request, upgrade-to-paid, and the public pricing endpoint.

## Calls made by the builder (owner can override)

1. Timetable, leave, events, holidays and academics setup stay **on** in the free plan. They are basic records and help the school get value from free.
2. Schools with 1,000 or more students pay ৳10, using the 500+ slab.
3. Free schools are never read-only and never get invoices.
4. Teachers can still sign in on the free plan; only student and guardian sign-in is locked.
5. The upgrade page shows the price for the school's current student count, using the same function as invoices.
6. The builder-check subagent was skipped for speed (owner priority). The final whole-branch review covers it.
