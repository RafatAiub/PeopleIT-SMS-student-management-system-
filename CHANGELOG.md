# Changelog

Newest first. Add one plain-English line per merged feature or fix.

Hashes are short commit IDs on branch `Habib`. Merge commits are collapsed into the feature they bring in. Current status and open decisions are in [docs/STATUS.md](docs/STATUS.md); where the code lives is in [docs/CODEMAP.md](docs/CODEMAP.md).

## Unreleased

Nothing yet.

## Released to production 2026-12-21, third deploy (main `51d21b0`)

- **App updates no longer get stuck (`67364c2`; tsc, vite build, 4 policy checks).** Signed-out screens and school-website pages (including "This website isn't available") switch to a new version at once; signed-in staff still get the Reload prompt. Open tabs check for a new version every hour. Before, a custom domain could stay on an old saved copy until every tab was closed.
- **Custom domain:** Vercel `VITE_APP_HOSTS` = `school.takesolutiontoday.com,peoplenit-sms-live.vercel.app` (both addresses open the app). Owner to add `https://peoplenit-sms-live.vercel.app` to `ALLOWED_ORIGINS` on Render if the old address should still allow sign-in.

## Released to production 2026-12-21, second deploy (main `21d09e9`)

Frontend only (Vercel `peoplenit-sms-live`); the backend redeployed with no code change. Checked on the live site: the new sign-in page shows, and the "new version available — Reload" message activates the waiting version and reloads (tested from an older saved version in Chrome).

- **Sign-in page redesign (2026-12-21; tsc, check-brand clean, i18n 0 missing, checked in Chrome in light/dark and English/Bangla).** The brand panel is plain ink in both themes (the old gradient turned grey-white in dark mode and hid the text) and shows a sample Today card (present, fees collected, payments to approve) with one red tick. Calm sentence-case labels, ink links instead of blue, no staggered fade-ins, pill Sign in button. Every string on the sign-in page, two-step screen and reset-password box is now in English and Bangla (`frontend/src/i18n/bn.auth.ts`), so Bangla mode is no longer half English. Sign-up, verify-email and reset pages share the new frame.

## Released to production 2026-12-21 (main `7405e36`)

Everything under "Included in the 2026-12-21 release" below is now live: backend `peoplenit-sms-prod` (Render; migrations `20261219100000_pricing_plans`, `20261220100000_selfserve_bank`, `20261220200000_signup_email_code`, `20261221130000_admit_card_seat_plan` and `20261221150000_coaching_mode` applied on start, all add-only) and frontend `peoplenit-sms-live` (Vercel). Checks: migration replay on an empty database + drift check exit 0, tsc both, vite build, targeted tests on Habib; after deploy, prod health 200, new routes answer 401, login page 200. Owner to check: no existing school sits on a plan with slug `free` (that plan now carries the Free locks).

### Included in the 2026-12-21 release

- **Coaching mode (2026-12-21, merge `f5e0559`; on Habib 127 tests in 11 files; migration `20261221150000_coaching_mode`, replay + drift exit 0, tsc both, vite build, check-brand clean, i18n 0 missing).** Settings → Modules → "Coaching mode" (off by default; the coaching quick-start template switches it on). Batches with course, tutor, days, time, dates and a seat limit; one student in many batches; one-time or instalment course fees billed as ordinary fee invoices (no second billing system, never billed twice); "Enrol into batch" in the enquiry drawer creates the student and moves the lead to Enrolled; optional automatic SMS reminders 3 days before each instalment and once when overdue (school SMS credits, honest sent / not-sent counts, "Fee reminders" dialog to send today's now); monthly tutor pay report per batch with CSV (report only, payroll unchanged). See [docs/features/coaching-mode.md](docs/features/coaching-mode.md).
- **Day 1 in 10 minutes (2026-12-20, merge `f7fad23`; migration replay + drift check exit 0).** A new school admin lands on a quick start after sign-up (also on the dashboard and in the setup wizard): pick School, Madrasa, Both or Coaching centre, confirm a ready template, add or import the first student, then take attendance and collect a fee (on Free, the fee step shows the one-click 30-day trial). Templates: school Play–Class 5 / Class 6–10 / Play–Class 10 with NCTB core subjects; Alia madrasa Ibtedayi 1–Dakhil 10; Qawmi/Hifz Nurani, Nazera, Hifz, Kitab 1–3; coaching SSC/HSC/Admission batches with Morning/Evening sections; fee heads with Bangla names (amounts 0 except an optional monthly tuition) and the current session (next year from November). Running it again adds only what is missing and never duplicates a class. After the first student the dashboard shows a "Your first day" card (student → attendance → fee, ticks itself) until attendance is taken and one fee collected. Setup checklist now starts classes → sections → students. "Coaching centre" added to institution types. No schema change. Doc: `docs/features/day-one.md`. Checks: tsc both, vite build, check-brand clean, i18n 0 missing, 59 backend tests in 3 files + 33 frontend logic checks.
- **Phone bottom bar and parent loop (2026-12-20, merge `3a0f9a2`; migration replay + drift check exit 0, 182 tests in 10 files, tsc both, vite build, check-brand clean, i18n 0 missing, mobilenav tests + related attendance/exams/results/notifications/SMS-credit tests).** On phone-width screens a bottom bar shows Home + two job tabs for the role (staff: Attendance and Fees; teachers: Attendance and Marks) + More (opens the full menu); it uses the sidebar's own list, so pages hidden by role, module switch or permission never appear, and plan-locked ones show a lock. 56px tap targets, safe-area padding; fixed save bars sit above it. Parent loop: saving attendance with absentees asks "N absent today — send SMS to their parents?" (the register now sends only the free in-app alert on save); publishing an exam asks "Results published — notify parents?" (in-app + email, SMS optional). SMS goes through the normal notification queue and the school's SMS credits, shows a dry-run plan before Send and an honest result after (sent to queue / already texted / no phone / turned off SMS / blocked for credits), and never texts the same parent twice for the same day or exam; an earlier failed or no-credit try is retried when staff confirm again. Unpublished exams no longer notify families on marks entry. No schema change. Doc: `docs/features/mobile-nav-parent-loop.md`.
- **Admit cards and seat plans (2026-12-20, merge `f61fd63`; on Habib: replay + drift exit 0, 95 tests in 6 files; migration replay + drift check, tsc both, vite build, check-brand clean, i18n 0 missing, 65 tests in 4 files).** Exam → Admit cards prints cards for a class, a section or chosen students, 2 or 4 to an A4 page, in English, Bangla or both: school name and logo, photo, name, ID, class, roll, seat, the class's exam routine, two signature lines and a QR with the student ID. Students blocked for unpaid fees (Fees → Dues setting) are left out and listed with the reason. Exam → Seat plan: exam rooms (rows × benches × seats), auto-seating by roll or with two classes mixed on each bench, click two seats to move or swap a student, and PDFs of the room-wise seat list and the door sheet (classes and roll ranges). Module switch `admit_cards` (on by default), permission `admitCards`. Migration `20261221130000_admit_card_seat_plan` (`ExamRoom`, `SeatPlan`, `SeatAssignment`). Doc: `docs/features/F-admit-cards-seat-plans.md`.
- **Sign-up email code and optional EIIN (2026-12-20, merge `57f959e`; migration replay + drift check, tsc both, vite build, check-brand clean, 319 tests in 9 files, headless browser run).** Sign-up is now two steps: the form, then a 6-digit code emailed to the admin (10 minutes, 5 tries per code and 15 per email a day, "Send a new code" once a minute, at most 10 codes). Only the browser that filled in the form can finish it. The school, admin and trial are created only after the right code, so nobody can take an EIIN or email without owning the inbox. EIIN is optional for coaching centres; a blank one gets a generated 8-digit code starting with 9, shown after sign-up. Code email is in English and Bangla. Migration `20261220200000_signup_email_code` (`PendingSignup`).
- **Self-serve sign-up and 30-day trial (2026-12-20, merge `3b85161`; migration replay + drift check, tsc both, vite build, check-brand clean, 222 tests in 16 files, headless browser run).** Schools sign up from the front page (`/signup`) and are live at once on Free; one 30-day free trial per school unlocks everything (button on sign-up, upgrade page and Billing). Trial banner with days left and the first-bill estimate. First bill on the trial-end day, due 7 days later. Pay by bKash, Nagad, Rocket or the new bank transfer with a TrxID/reference: access stays on, bill shows "Paid, being checked". Unpaid after the due date (no TrxID waiting) → the daily job drops the school to Free, data kept; paying switches it back. Owner review buttons now read Received / Not received ("Not received" on an overdue bill drops to Free). Migration `20261220100000_selfserve_bank` (BANK provider + bank fields). Replaces the "first calendar month free" open decision with "30 days from start". Review fixes: the trial bill is written off only once per school; only Free schools can switch themselves (negotiated prices untouched); a TrxID protects or restores only when it covers the bill, and not after 3 "Not received"; a super-admin pause is never undone by a TrxID; plan amounts shown to admins only.
- **Pricing and plans (2026-12-19, merge `7c3d887`; migration replay + drift check, tsc both, vite build, check-brand clean, tests pricing-logic/api/locks/upgrade, Playwright checks).** Free plan (up to 50 students; records, classes, attendance, notices) and one paid plan priced per student from an editable price list: under 100 ৳30, 100–299 ৳20 (min ৳3,000), 300–499 ৳15 (min ৳6,000), 500+ ৳10 (min ৳7,500). Locked parts show an upgrade page with the school's own price, Request upgrade, Call and WhatsApp; the sidebar marks them with a lock; the server refuses them (402) and blocks student/parent sign-in on the free plan. Super-admin chooses Paid-first-month-free / Paid / Free when approving, edits the price list (Billing → Price list), upgrades schools in one click and sees a money summary on the dashboard. Front page gets a Pricing section with a student calculator. Active plans with no end date no longer show "renews in 0 days". Doc: `docs/features/pricing-plans.md`. Review fixes (`9d62981`): every free-plan module is locked on the server (library, transport, HR, inventory, admissions CRM, analytics, QR attendance, API access), the 50-student cap also covers CSV import and re-activation, open student/parent sessions end at the next refresh, price-list rules (rate above 0, a bigger school never pays less) and a log line for every price change, price-list pricing in the billing-profile window, and plan choice in the Register Institution wizard.
- Rebrand follow-ups (`46529f9`, `6d698f7`; check-brand clean, tsc, vite build): front-page fonts load once; "primary" badges are solid ink and "accent" badges soft red, so the three badge styles look different; ID-card step circles and the marks-grid button stay readable in dark mode; front-page screenshots recaptured with the red "NIT" and red sidebar marker.
- **Black-and-red rebrand, FairLaunch style (2026-12-17; check-brand clean, tsc, vite build, checked with Playwright: front page English/Bangla at 1440 and 390 px, app dashboard/fees/students in light, dark and Bangla).** Whole app: orange retired; `primary-*` is now an ink scale (`#0a0a0a`), new red `brand-*` scale (`#e5241d`), `accent-*` neutral; pill buttons with hover lift, press shrink and focus ring, new `brand` button variant; softer 16px cards; near-black sidebar with a red active marker; red flat logo; Clash Display headings and General Sans text (Bangla keeps Hind Siliguri); dark mode turns ink fills off-white. About 30 screens with hard-coded orange fixed (Events "Competition" is now violet). Front page rebuilt: 80px headline with red pill call to action, big-number strip, black finance card with the demo school's real figures, grey AI bento, new "get started" steps (`landing/Steps.tsx`), FAQ with red +/×, black closing panel; all screenshots recaptured in the new brand. New guard `scripts/check-brand.cjs`. Design: `docs/superpowers/specs/2026-12-17-fairlaunch-rebrand-design.md`.
- Front page polish with the Unslop skill (owner chose the middle level): removed decoration (drifting background lights, dot grid, glows, orange shadows, scroll-floating cards and phones, uppercase tracked labels, pill badge, catch-all hover effects); kept product motion (headline reveal, dashboard tilt, sticky showcase, sideways showcase, wipe-in, counters, zoom). Warm paper colours, one icon stroke, headline now says what it does ("Run your entire school or madrasa, in one app, Bangla and English"), counters reduced to real figures. New signature: every section label shows English and Bangla together. Project rule added: use the Superpowers skills for feature and bug work (CLAUDE.md).
- Front page v5: animated premium presentation. Line-by-line hero headline with drifting brand light, dashboard that tilts upright on scroll with floating cards (real demo values) and counters of real numbers; sticky school showcase (students, attendance, results, reports); finance section with wipe-in screenshot; dark AI section with 9 capability cards and risk summary; admissions / website / chat as a sideways-scrolling showcase on large screens (stacked on phones and with reduced motion); parallax parent phones; searchable, filterable 66-feature grid; click any big screenshot to see it full size; scroll progress bar and active section in the header. New screenshots: students list, fees overview, website builder. No new libraries.
- Front page v4: calmer, professional design. Geist font (English) with Anek Bangla / Hind Siliguri (Bangla); sharp 2x/3x screenshots taken with Playwright from the showcase school, with Bangla versions where the app screen is fully translated; new layout (hero with dashboard + phone, feature tiles, dark AI section, CRM / website / chat rows, parents + madrasa cards, feature list, FAQ, closing steps). Feature tabs, timeline and typing effects removed.
- **Front page: real screenshots (2026-12-17; tsc, vite build, checked in Chrome at desktop and 390px).** The drawn mock-ups for the main parts are now real screenshots of the app, taken from the local showcase school (`sms_showcase`, `scripts/seed-showcase.ts`) in light mode, with phone numbers masked: dashboard (hero, with the SMS and PAID-receipt cards still animating on top), attendance, fees, Hifz (feature tabs), AI academic risk, admissions board, school website and messages. 8 WebP files in `frontend/public/landing/` (20–62 KB each, lazy-loaded except the hero) shown with a new `Shot` component in `landing/kit.tsx`. Website and chat screenshots now run full width. Exams and parent tabs, the AI chat and Madrasa switch stay as illustrations. Landing JS went from 154 kB to 114 kB.
- **B131 fixed:** AI Assistant overview showed "Outstanding due ৳0" once invoices were marked Overdue; it now counts OVERDUE invoices too (`ai/ai.service.ts`). Tests ai-logic + p0-security 75/75.
- **Front page v3: every feature shown (2026-12-17; tsc, vite build, checked in Chrome at desktop and 390px, English and Bangla).** New sections in `pages/public/landing/Platform.tsx`: **AI** (an admission-assistant chat that types its answer, students who may need help, an enrolment forecast line, a report-card comment draft, and the full list of AI tasks); **Admissions CRM** (a pipeline board where an enquiry moves from New enquiry to Admitted, plus tasks, timeline, duplicates, conversion report, online admission); **Website builder** (a school site that builds itself block by block, with pages, AI generation, blog, forms, albums, circulars, own domain, shop, online courses, import, custom code); **Chat and communication** (a teacher–parent chat ending in a parents'-day booking, plus notices, notifications, SMS/email campaigns, meetings, events); and **Everything included**, a filterable grid of 66 features in 9 groups. Menu now: Features, AI, Admissions, Website, Madrasa, All modules. Hero line and FAQ mention AI, CRM and the website. Copy checked against the code (e.g. notice audiences, campaign targeting); nothing advertised that only exists as a config label.
- **Front page v2 (2026-12-17; tsc, vite build, checked in Chrome at desktop and phone width).** Rebuilt with motion: a live app window in the hero (the register fills in row by row, an absence SMS appears, a fee receipt gets stamped Paid) on ruled register paper; a "Made for Bangladesh" strip; five interactive feature tabs that rotate on their own (attendance, fees with TrxID approval, exams with GPA, parent SMS, Hifz); a "school day" timeline that draws as you scroll; a parent-portal phone; a working Madrasa mode switch; role cards; steps; an animated FAQ; a dark closing band and a fuller footer. Instrument Serif for headlines. Respects reduced-motion. Files: `pages/public/landing/` (kit, Hero, FeatureTabs, Sections). Built with the ui-ux-pro-max and Unslop skills.

- **Public front page (2026-12-17; tsc, vite build, checked in Chrome in English and Bangla).** Visitors who are not signed in now see a front page at `/` instead of being sent to the login page: what the app does, a preview of the attendance register and a paid fee receipt, the features, Madrasa mode, how to start, FAQ, and "Book a demo" / "Sign in". Signed-in users still land on their dashboard. No prices or unverified claims. The login page logo now links back to the front page. Designed with the Unslop skill (warm paper neutrals, brand orange as the only accent).
- **Fix B130 (attendance, major):** between midnight and 6 am Bangladesh time, today counted as a future date and could not be marked; attendance pages now use local dates. B128 (welcome message language) confirmed in the browser.

- **E2E bug fixes B119–B129** (B118 closed: by design, parents sign in with the student's ID and password):
  - Approving a school now says plainly if the set-password email failed and shows the link to copy (B119).
  - Past-due invoices turn Overdue when the invoice list is opened, at most once per 10 minutes per school, even with background jobs off (B120).
  - Phone, address and EIIN from the application are copied to the new school's profile (B121).
  - Browser autofill no longer puts the admin's own login into the add teacher, student or user forms (B122).
  - Admission form: optional uploads, guardian date of birth and occupation are no longer marked required; "Caste" is removed (B123).
  - A duplicate mobile number or email now gives a plain message (B124).
  - Hifz: no completion estimate until there are 7 lesson days in the last 30; the para the student is on shows as In progress (B125). Number fields select their value on click (B126).
  - Setup wizard opens on step 1 for a new school and ticks "Type of institution" after saving (B127).
  - The welcome message follows the chosen language (B128).
  - Attendance: unmarked students stay unmarked (the server no longer reports them as Present); the footer says they will be saved as Present (B129).
  - Attendance: between midnight and 6 am Bangladesh time, today was treated as a future date and could not be marked; attendance pages now use local dates (B130).
  - Checked in the browser on 2026-12-17: B120, B122, B125, B126, B127, B129, B130.

## Released to production 2026-12-16 (main `0f7c939`)

Everything below down to the 2026-12-12 release is now live: backend `peoplenit-sms-prod` (Render, migrations `20261215100000_bd_default_fields` and `20261216100000_saved_views` applied on start) and frontend `peoplenit-sms-live` (Vercel). Checks before push: migration replay on an empty database plus drift check exit 0, vite build. Production SMS is now on: `SMS_ENABLED=true`, `SMS_PROVIDER_PRIMARY=SMSBD`, startup log "SMS: LIVE (sms.bd, no fallback)". A live test SMS was delivered through sms.bd (Bangla text, charged as 1 SMS, ৳0.40).

- **sms.bd SMS provider (2026-12-15; tsc both, 39/39 provider and 20/20 SMS-credits tests).** New provider `SMSBD` for sms.bd (Alpha SMS, `api.sms.net.bd`): send, balance and delivery status, with failover like the others. Set `SMS_PROVIDER_PRIMARY=SMSBD`, `SMSBD_API_KEY` and optionally `SMSBD_SENDER_ID`. Super-admin SMS pages show it as "sms.bd". Not yet checked against a live account.

- **Fix B076, B077 (HR staff, 2026-12-13; tsc both, 2/2 new phone tests).** HR → Add Staff takes Role from the school's Staff designations and Department from departments staff already use (editing never forces a change). HR and Staff Management store Bangladesh mobiles as 01XXXXXXXXX (`tidyPhone` in `backend/src/utils/phone.ts`; foreign numbers kept as typed) and HR shows them as 01XXX-XXXXXX.
- **Today screen follow-ups (branch `feat/today-followups`, merged 2026-12-13 in `8ed8130`; tsc both, vite build, Bangla 0 missing, 12/12 tests).** The principal's Today screen loads its counters in one call, `GET /api/v1/today/summary` (admins), and adds two cards: pending parent bKash/Nagad TrxIDs (count, newest three, button to Fees → TrxIDs, shown to whoever can approve them) and families with overdue fees (count and amount, same "overdue" rule as the dues module). A failing section is listed in `failed` while the rest still load. `/fees?tab=trxids` opens the TrxID queue.
- **UAT minor/cosmetic bug batch (branch `fix/uat-minor`, merged 2026-12-13 in `4fe21e1`; tsc both, vite build, Bangla 0 missing, 9/9 new, 16/16 Track F, 35/35 security, 18/18 Track E tests).** 52 of 57 open bugs fixed (15 were duplicates). Highlights: the login page never shows demo accounts in a production build (B057); parents and students see only help articles meant for them (B115); direct messages notify the receiver (B014); a campaign texts a shared phone once (B013); dates show DD/MM/YYYY on ID cards, leave and lectures (B019, B070); disabled buttons are grey, never white on light orange (B056); System Health reports DEGRADED when SMS, email or jobs are off (B090); the same book can't be issued twice to one student (B089); payslip shows the amount in words (B071); submitted assignments no longer show "Overdue" (B111). Open: B076, B077, B109; B032 needs a decision. Details per bug in docs/qa/BUG_TRACKER.csv.
- **Track E record pages (branch `feat/record-pages`, merged 2026-12-13 in `390a333`; post-merge: tsc both, vite build, Bangla 0 missing, 18/18 Track E and 2/2 tenant-isolation tests; in the branch also 24/24 Track D, 15/15 permissions logic).** New staff/teacher record page at `/staff/:userId`: header card plus tabs for overview (contact, employment, Bangladesh details with NID/bank masking, custom properties), classes and subjects (class-teacher roles, timetable subjects, periods per week), this month's attendance, leave requests and balances, payroll (admin or staff approve only), documents and timeline. Names in /teacher/details, /staff and HR staff link to it. Staff open their own record; teachers get 403 on others; other schools 404. Student profiles get an Associations panel (class teacher, guardians, family, siblings, and the enquiry the student came from for admins), and the student Timeline tab now shows the activity timeline. New read-only API `/api/v1/staff-record` (`GET /:userId`, `GET /students/:studentId/associations`). No schema change.
- **Track L Bangla strings (branch `feat/bangla-strings`, merged 2026-12-13 in `d26ddb9`; tsc, vite build, coverage 0 missing).** About 1,030 UI strings that showed English in Bangla mode now have Bangla (website builder, classwork, timetables, public pages, notices, reports, plus 3 strings from Tracks D and G), in `frontend/src/i18n/bn.missing.ts`, spread last in `bn.ts`. Keys another dictionary already has were dropped so reviewed translations win. New check: `node frontend/scripts/i18n-missing.cjs` lists any string without Bangla.
- **Track G list data tools (branch `feat/data-tools`, merged 2026-12-13 in `06e9b95`; post-merge: replay + drift 0, tsc both, vite build, 17/17 data-tools and 12/12 module-switch tests; before merge also 24/24 Track D, 35/35 p0-security, 16/16 Track F).** Students, guardians and enquiries lists get filters on any field or custom property (is / is not / contains / empty / not empty / greater / less, match all or any), saved views as tabs (personal, or shared with the school by an admin) that keep filters, columns and sort, bulk edit of one field (custom properties honour their own edit rights; every change is logged on the record's timeline), bulk CSV export and bulk delete to the trash with confirmation. Students also get an import wizard: CSV/Excel upload, column mapping to standard fields and custom properties, a dry run with row errors, then import of the valid rows. New module switch `data_tools` (on by default). Migration `20261216100000_saved_views` (additive). See [docs/features/TG-data-tools.md](docs/features/TG-data-tools.md).
- **Track D Bangladesh default fields (branch `feat/bd-fields`, merged 2026-12-13 in `2b95fd8`; post-merge: replay + drift 0, tsc both, vite build, 24/24 Track D, 35/35 p0-security, 16/16 Track F tests).** Real columns and form fields for what Bangladeshi schools must record. Students: Bangla name, birth registration no., father/mother names (English and Bangla) and NIDs, present and permanent address (division, district, upazila, union, village, post office, post code). Guardians: Bangla name, NID and BD phone checks. Teachers and staff: new "Bangladesh details" panel (`/api/v1/employee-details`) with NID, parents' names, employment type, MPO status/index/date, pay grade, bank details and education history. Institution: type, education board, board codes, structured address. Subjects: code and Bangla name; offerings get CQ/MCQ/practical/CA mark distribution and subject type; results store the parts, grade point and absent. Fee heads get a type, leave types an annual entitlement and carry-forward, payroll a payment method and reference, Hifz entry level. NID shows only to admins or roles with edit rights; bank details only to admins or staff approvers. Migration `20261215100000_bd_default_fields` (additive).
- **Track H (branch `feat/ai-config`, merged 2026-12-10; post-merge: drift 0, tsc both, vite build, 5/5 reject-notice and 8/8 AI-config API tests): TrxID rejection notice, AI settings per task, AI usage and cost, Bangla quality check.** Rejecting a parent's bKash/Nagad TrxID now sends the family an in-app notice with the reason (new type `FEE_TRX_REJECTED`; email/SMS queued through the existing notification queue, sent only where configured). New /ai/settings: provider and model per task (lesson plan, question paper, report comment, translation, chat, everything else), on/off per task, monthly request/token limit; super admin sets platform defaults and a ceiling. API keys stay in the server environment. New /ai/usage: requests, tokens and estimated cost by task, model and month; limit reached returns a friendly 429. Bangla output is checked (Bangla-script share, mojibake) and retried once on the next provider/model, tagged BN_OK / BN_RETRIED / BN_LOW. Migration `20261214100000_ai_config_usage` (additive: `AiSettings`, `AiUsageLog`).
- **Track F UAT bug fixes (branch `fix/uat-bugs`, merged 2026-12-10).** Post-merge checks: tsc both workspaces, vite build, 16/16 Track F tests, 35/35 Track A security tests. All-day events save; students and guardians get a read-only exam routine; CSV/Excel import keeps Bangla names, dates, roll numbers and phone zeros; full-name student search; correct librarian overdue and report teacher/revenue figures; pending TrxID shown on the invoice; admin can reset a user's password or two-step verification; no 404 for schools without a subscription; clearer page titles and access messages. 16 API tests in `tests/uat-track-f.test.ts`. Six bugs wait on owner decisions (see BUG_TRACKER.csv).
- **Fix: document uploads never finished in the browser (dev mode).** React StrictMode's test remount marked each upload as cancelled before the file was sent, so the row vanished with no error. The image preview also broke for the same reason. Fixed in `useFileUpload.ts` and `FileUpload.tsx`; checked in a real browser (upload → complete → listed → preview).
- **T17 property engine (Track C, branch `feat/properties`, merged 2026-12-10 in `035b0f4`).** Custom fields become HubSpot-style properties on 26 objects (students, guardians, families, enquiries, classes, sections, subjects, exams, courses, fee types, invoices, payments, concessions, income/expenses, teachers, staff, leave, payroll, school, branches, library books, assets, vehicles, routes, events, support tickets). Migration `20261210130000_t17_property_engine` (additive).
- 20 property types: text, multi-line text, number, phone (Bangladesh numbers tidied to 01XXXXXXXXX), email, link, date, date and time, dropdown, checkboxes, radio, yes/no, money, percent, files, image, staff member, linked record, auto ID (e.g. STU-2026-0001) and formula (calculated, no code execution).
- Settings → Properties replaces Settings → Custom fields (the old address redirects): objects grouped by area, search and filters, groups, drag to reorder, Bangla labels, options editor, validation, default values, who can see and edit, branch limits, show on create/edit/table, archive/restore, delete only when unused. New permission `properties` (admins only by default).
- Property changes go to a shared activity timeline per record. Admission wizard, student edit/profile, guardian, enquiry, teacher and staff forms use the new property form; students and enquiries lists can show property columns and include them in CSV export.
- Behaviour change: properties are hidden from students and guardians unless an admin lists their role; new properties named like NID, passport, bank or salary start admin-only.

- T16 file storage (merged 2026-12-11): real uploads up to 25 MB through one storage layer (`STORAGE_PROVIDER=local` disk or `s3` for Cloudflare R2 / S3 / B2 / MinIO). New `/api/v1/files` API, `FileObject` table (migration `20261210100000_t16_file_storage`), private files only through 5-minute signed links, other schools get 404, storage quota (`limit.storage_mb`), daily cleanup of abandoned and deleted files.
- Documents tab on the student profile and a Documents drawer on teachers and staff: categories, drag-and-drop multi upload, preview of images and PDFs, download, rename, recategorise, delete and restore within 30 days. Medical documents only for record editors and the student's guardians.
- Images are compressed in the browser before upload (long side 2000 px, avatars and logos 600 px, WebP or JPEG at 85%); the upload row shows the saving.
- Lecture, assignment, student document, ledger and event image fields accept uploaded files as well as links.

- **Track A security and blocker fixes (merged 2026-12-11).** Bug IDs from docs/qa/BUG_TRACKER.csv.
- Sign-in no longer needs email confirmation for accounts an admin creates or for people who set a password through a one-time link; admins can approve self sign-ups without waiting for the confirmation, and the approver is recorded. The confirmation step remains for unapproved self sign-ups while email is on (B059, B041, B060).
- /apply with an email that is not on the allow-list now shows a clear message on the form instead of jumping to the sign-in page (B042). Approving a school shows and copies the one-time set-password link, with Resend link, instead of an empty password (B043).
- Notices: each role sees only its audience, and only active, published notices; inactive notices are for managers only. The isActive=false filter works. Teachers edit and delete only the notices they wrote; notices now record their author (B001, B015, B003).
- Teachers' AI Insights no longer show fees, dues or collections (B002). Direct messages follow who-may-message-whom rules on the server (B004). Teachers see only guardians of their own classes, and NID numbers only show to admins or roles with guardians edit (B028).
- The built-in Teacher role can no longer delete or approve students (B061). Librarians get a short student lookup (name, ID, roll, class) with no export (B052, B093). Custom-role rights now open the matching pages and menu items (B065).
- HR Add Staff and Staff Management give the login that fits the job (teacher, librarian, accountant, transport officer, or no login), never Management or Admin, with an optional "Login access" choice (B062, B063).
- Payroll: the single-staff dialog adds numbers correctly, and the batch skips staff with no base salary and lists them (B064, B066).
- Opening a page no longer creates classes, sections, a session year or exams. Starter data is created only when the admin asks for it in the setup wizard (B044).
- Admission saves only on the final Submit, and a class section is required (B045). Duplicate roll numbers in a section are refused with a clear message (B029).

## 2026-12-10

- Copy pass across the whole app using the owner's chosen writing rules (no-ai-slop / Not-Ai): plain, specific wording and no em dashes in screens, emails, notifications, public site, help centre and docs (309 files). Bangla dictionary keys renamed to match (145) and Bangla punctuation cleaned (149); missing-translation count unchanged. The AI system prompt follows the same house style. (`c8377d8`)
- Platform completion plan and UAT bug tracker: [docs/plans/PLATFORM_COMPLETION_PLAN.md](docs/plans/PLATFORM_COMPLETION_PLAN.md), [docs/qa/BUG_TRACKER.csv](docs/qa/BUG_TRACKER.csv). (`7dcb2f1`)

## 2026-12-09

- AI: OpenRouter added as a provider (Claude → OpenRouter → Gemini → demo templates). Set `OPENROUTER_API_KEY`; optional `OPENROUTER_MODELS` comma list (defaults to current free models). Thinking models keep reasoning out of the reply, and failures log OpenRouter's reason. Free models produce weak Bangla; a cheap paid model is recommended for real schools.

## 2026-12-06

- Showcase demo data script (`backend/scripts/seed-showcase.ts`): fills a local `sms_showcase` database with a realistic school (420 students, 6 months of fees, attendance, results, Hifz, CRM, HR/payroll, library, transport, a published website and more) for demos and screenshots. It refuses to run against any other database. Run it from `backend/` with `SKIP_DOTENV=true DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_showcase npx ts-node --transpile-only scripts/seed-showcase.ts` while the local backend is running.

## 2026-12-02

- P1b parent TrxID payments: a school adds its bKash/Nagad/Rocket number (Fees → bKash / Nagad TrxIDs → Receiving numbers); parents pay by Send Money and submit the TrxID from My Fees; fee collectors approve (receipted payment, invoice credited) or reject with a reason the parent sees. No paid gateway needed. See [docs/features/P1b-fee-trx-submissions.md](docs/features/P1b-fee-trx-submissions.md). (`14a4b08`)
- CLAUDE.md: team rules for working in parallel (secrets, worktrees, separate test databases, schema merge check).

## 2026-11-30

- T15 Hifz tracker (Settings → Modules → Qur'an / Hifz): halaqas, daily sabaq/sabqi/manzil entry with Hijri date, 30-para progress and para tests, monthly report + CSV, student-profile tab and a parent/student view; guardians get an in-app notice when a para is completed. See [docs/features/T15-hifz.md](docs/features/T15-hifz.md). (`66d5e32`)
- Madrasa mode: one switch in Settings → Modules turns every Islamic/madrasa feature on or off at once; the setup wizard asks "School / Madrasa / Both". (`66d5e32`)
- P6 Security hardening: rate limits, HTTP security headers, refresh-token rotation with reuse detection, 2FA attempt limits and replay guard, scheduler locks so two servers never run the same job, Brevo webhook token, no self-approved leave, and the server refuses to start in production on placeholder secrets. See [docs/features/P6-security.md](docs/features/P6-security.md). (`0743bea`)
- P7 Approving a school application now emails a one-time set-password link instead of a plaintext password; optional Cloudflare Turnstile on the public form (skipped when no key is set). (`0743bea`)
- Legal pages: Terms, Privacy and Refund at /terms, /privacy, /refund in English and Bangla (draft, needs lawyer review), footer links on public pages, required consent checkbox on /apply and /register. (`0743bea`)
- Principal "Today" screen at /today and on top of the admin dashboard: money, attendance, admissions, approvals and AI risk cards with one-tap links. (`0743bea`)
- Team agents (business analyst, competitive analyst, bizdev researcher, lead engineer, product-design engineer) and sourced research in docs/research/.

## 2026-11-28

- P1b: schools can pay by bKash/Nagad/Rocket manually. They submit the TrxID, the super-admin approves it, and the bill is credited and the school unlocked automatically. Works for SMS packs too. (f91abf2)
- Project tracking docs: CLAUDE.md, docs/CODEMAP.md, docs/STATUS.md, CHANGELOG.md (af3a736)
- T9 Parent-teacher appointments: teachers set availability, parents book slots, reminders go out (`5b6d5a3`)
- T6 Custom roles, a permission editor, and staff limited to their own branch (`1fcc67a`)
- T8 General ledger: cash book and an income vs expense report (`ec2e491`)
- P3 Print designer for invoices and receipts, Bangla PDFs, invoice export (`908dd95`)
- P2b Fee settings you can change: discount limit that needs admin approval, invoice/receipt notices to guardians, dues restrictions under Settings > Fees (`1c68ea6`)
- P4 Finished: dues grid, reminders to defaulters, fee report export, fee-based student restrictions (`38d4559`)

## 2026-11-14

- P1 Platform billing (PeopleNIT bills schools), P5 SMS credits wallet, safety guard for the test environment; P2/P3/P4 started (`c52a049`)

## 2026-10-31

- P0 Urgent fixes: no duplicate emails, SMS status reported honestly, fee reminders fixed, double-payment race fixed, expired subscriptions blocked on the server (`3226355`)

## 2026-10-30

- Docs: Bangladesh production plan covering platform billing, school fees and messaging (`5627b03`)

## 2026-10-17

- T4 Admissions CRM: stage board, tasks, daily digest, duplicate finder, report. T5 Trash and restore (`ccece41`)
- T2 Character (akhlaq) scoring and badges. T3 Family profile with "pay all children at once" (`2c5fdf7`)

## 2026-10-16

- T0 Module switches (Settings > Modules). T1 Donations, Zakat and Sadaqah (`fe0c1a0`)
- Docs: Amanahly comparison, Islamic/madrasah edition plan and build brief (`64554cb`, `18c0bc6`)

## 2026-10-03 to 2026-10-05

- Website builder: dynamic collections, profile pages, data bindings, Liquid custom modules (`8279ea9`), plus a guide (`523ab6e`)
- Faster app: background jobs optional, smaller offline cache, app shell only precached (`001df7a`, `503e8d1`)
- Local dev safety: a dev script that never reads production settings; real local email via a git-ignored secrets file (`e13864e`, `e817f83`)
- Build fix for archiver types (`6ff6f86`); feature plan v4: website builder, AI lessons, cameras/face attendance (`0af0995`)

## 2026-09-29 to 2026-10-01

- Deploy: Render blueprint for a full dev deployment, Render build fixes, JWT secrets copied from main, CORS for new Vercel frontends (`f539f5c`, `fbec45c`, `18f7bad`, `fa5a61b`)
- Merged the best of `main` and `Habib` into `dev` (`0499eb4`); leave-type database link fixed (`78d534c`)
- Security: user list limited to your own school unless super admin (`c2b1dd1`)
- Brevo email pipeline, school-portal templates, school-data blocks, ZIP import, email admin screen (`a6e07e3`, `77f0647`)
- Notifications dropped for deleted schools; credit only with an explicit grant (`f3b8a8d`)
- Docs: launch plan, Contabo guide, draft CI/CD, production migration notes (`3bda087`, `7feb765`)

## 2026-09-26 to 2026-09-28

- School website builder: drag-and-drop editor, 10 templates, public sites, blog, forms, custom domains, AI generator, shop, courses (LMS), custom code (`e7442c6`, `66b28ff`, `8a7b35f`, `4973a73`)
- SaaS features: API keys, webhooks, support tickets, data export, usage costs, help centre, offline mode (`3d2925e`); plan limits, branches, device sessions, onboarding (`91219ae`)
- Fees setup, custom notifications, website content, System Update page (`ae63f0a`)
- Analytics for finance, attendance and academics, with saved views and scheduled reports (`0ecb266`)
- Inventory, library fines, transport stops and billing (`ad58a69`); staff and subject attendance, QR check-in, payroll (`98b1694`)
- AI with fallback (Claude > Gemini > demo), review queue, knowledge base (`f89aa7e`)
- Academics: grading scales, promotion, merit list, transcript, exam timetable (`1b5c575`)
- Campaigns, message groups, admissions CRM, custom fields, targeted notices (`c0d4b8d`)
- Online fee payments (demo mode), receipts, concessions, bulk invoicing (`dfebf5e`)
- Full UI redesign with a new design system, and the Wave A security fixes, role dashboards and student profile (`6bb3189`, `635ffdd`, plus page redesigns)
- Bangla translations for the new pages (`cd2739f`, `6b4ee18`); attendance sheet and exam calendar fixes (`8dde358`); rate limits use the real client IP behind a proxy (`602b017`)

## 2026-09-21 to 2026-09-22

- Sign in with phone or email, email verification, two-step verification (`5d88155`)
- New student admission form, online registrations, teacher module, leave management, category page (`a00efb6`, `79d077e`, `6002b82`)
- Academic management pages (`8176f6e`); lint fixes (`8932dba`)

## 2026-09-14 to 2026-09-16

- Frontend overhaul and new theme (`acf6872`)
- Super admin leads: public lead form, convert-to-school, allowlist of approved emails for applications, rate limit on rejected attempts (`f3e58bb`, `4724005`, `c65f2f4`, `c270cb1`)
- Bangladesh mobile number checks with clear messages (`3f0e446`)

## 2026-09-04 to 2026-09-09

- Notifications: in-app, email and SMS, fee reminders and absence alerts, billing alerts (`83b27d4`, `909a8f0`, `fc5f5f6`)
- Subscription billing screens redesigned; plans can be deleted/restored (`856866f`, `afce1a0`); QA fix passes (`30852ef`, `5d98d3e`)
- Redis connection stabilised for launch scale (`daa9116`); app refuses to start in production with localhost URLs (`479d419`)
- Deleting a school now removes everything linked to it (`1ee3351`); renamed to PeopleNIT SMS (`5ee4951`)
- Bulk student import from CSV/Excel (`1631257`)

## 2026-08-27 to 2026-08-29

- SSLCommerz subscription billing (`89b9818`, `8d19a25`); server no longer waits for Redis to start (`e8bb2a5`)

## Older (2026-07-07 to 2026-08-24, about 120 commits)

- Project started 2026-07-07 as a multi-tenant school SaaS: students, classes, attendance, results, timetable, HR, fees, roles.
- July: light-mode overhaul, new dashboards (guardian, student profile), user photo uploads, institution dropdown at login, school deletion, Render/Vercel deploy fixes, ESLint and CI.
- August: report card downloads, NCTB curriculum model, timetable auto-loads subjects, lecture materials, class 9-10 department checks.
