# Gap review — 2026-12-20

Three reviews in one place: features vs what buyers need, competitors (aXcelerate + South Asia + Bangladesh), and a code-level UX audit. Reviews read docs and code; nothing was clicked through live. Owner decides the order.

## Where we already win
- Only product with school + madrasa (Hifz, akhlaq, zakat) + lead CRM + website builder + AI in one bill.
- Self-serve Free plan and no-card trial. Local rivals sell by quote and demo.
- Bangladesh results format (CQ/MCQ, GPA, report card PDF), fees with TrxID approval, payroll, ledger, multi-branch.
- No Bangladeshi rival advertises AI.

## Where we lose today
- **Price:** local rivals charge ৳10–16 per student per month (Walton Bench, older vendors). Our first slab is ৳30.
- **bKash:** Netizen Eduman has a direct bKash link; we use manual TrxID approval (deliberate MVP choice).
- **Offline / biometric:** Walton sells installed, offline versions with fingerprint/face attendance. Our ZKTeco work is parked.
- **Coaching centres:** no batches, course enrolment, per-course or instalment fees, or per-batch tutor pay.

## Ranked plan

### Now — owner actions (nothing to build)
1. Switch background jobs on in production (auto invoices, due/absence SMS do not run today).
2. Top up sms.bd (balance ৳2.10 on 2026-12-16) and get a masking sender ID.
3. Release the unreleased work (pricing, sign-up, trial, front page, rebrand, bug fixes) — production stops at 2026-12-16.
4. Fill legal company details, PeopleNIT invoice issuer details, Turnstile key, new P6 secrets.

### Next — quick UX fixes (about 1 day, small)
1. Trial/billing banner and admin dashboard: hard-coded English → Bangla; new school sees one "Add your first student" card, not zero tiles.
2. Sidebar clean-up: remove duplicates (ID card ×3, Timetable twice, three website links); Academics order Class → Section → Subject → Session, Medium/Stream/Shift/Semester under "Advanced".
3. Setup checklist can't vanish with one click — slim "Setup 3/10" chip in the header.
4. "Import from Excel" button with template on the empty student list.
5. Collect fee first in the Fees menu.
6. Login: remove the dropdown that lists every school on the platform (privacy).

### Then — big moves (pick order)
A. **Day 1 in 10 minutes** (medium): ask school type (school / madrasa / coaching), seed classes, subjects and fee heads from a template, then guide: add or import 1 student → take attendance → collect 1 fee.
B. **Coaching mode** (large, behind a module switch): batches with seat limits and timing, one student in many courses, per-course / one-time / instalment fees, enrol-from-lead in the CRM, automatic SMS follow-up, tutor pay per batch. Takes aXcelerate's useful parts; skips its Australian compliance.
C. **Role-first navigation** (large): job-based menu (Daily, People, Money, Academics, Communicate, Settings) and a phone bottom bar (Home, Attendance, Fees, More).
D. **Parent loop** (medium): after attendance "12 absent — send SMS?", after results "Published — notify parents?".
E. **Upgrade page** (medium): Free vs Paid table and bKash/Nagad steps inline instead of "We will call you".
F. **Admit card and seat plan** (medium, confirm it doesn't exist).
G. **Online MCQ model tests** (large, later; paid add-on for coaching).

### Not now
Native app, WhatsApp API, bKash merchant gateway, ZKTeco, other countries, more website/shop/AI tabs, T10–T14 extras.

## Open decisions for the owner
1. **Free default vs trial default.** No plan chosen → Free (owner's call). Cost: on Free, fees, exams, results and SMS are locked, so a new school's first try at the money features hits a lock. Options: keep Free; default to trial; or keep Free but show "what Free excludes" and a one-click trial on each lock.
2. **Entry price.** ৳30 vs local ৳10–16. Keep and justify with website + SMS bundle, or lower the first slab.
3. **Which big move first** (A–G).

## Sources
- Features: docs/CODEMAP.md, docs/STATUS.md, CHANGELOG.md, docs/plans/SAAS_PRODUCTION_PLAN.md, docs/features/T4-crm.md, docs/research/*.
- Competitors (checked 2026-12-20): axcelerate.com.au (pricing, CRM, learner onboarding), Capterra / Software Advice (aXcelerate, Teachmint, Fedena, Classter, MyClassboard), GoodFirms (Eduman), Capterra India (Sabaq), waltondigitech.com (Bench), teachers.gov.bd buying guide. Bangladeshi vendor prices and complaints mostly unverified.
- UX: frontend/src/components/Layout/Sidebar.tsx, components/saas/*, pages/dashboards/SchoolAdminDashboard.tsx, pages/Login.tsx, pages/public/ApplyInstitution.tsx, backend/src/modules/saas/onboarding.logic.ts.
