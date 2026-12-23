# Project status

Last updated: 2026-12-21. Update this file whenever a feature is merged, parked or decided.

To find the code for any feature, see [CODEMAP.md](CODEMAP.md). For the history of changes, see [CHANGELOG.md](../CHANGELOG.md).

## Done (on branch Habib)

| Feature | Track | Where to look (doc) |
|---|---|---|
| Urgent fixes: email dedupe, honest SMS, payment race, subscription block | P0 | [features/P0-fixes.md](features/P0-fixes.md) |
| Pricing and plans: free plan, per-student price list, upgrade page, money summary | Sell | [features/pricing-plans.md](features/pricing-plans.md) |
| Self-serve sign-up (email code, EIIN optional), 30-day trial, pay by TrxID/bank, auto-drop to Free | Sell | [features/pricing-plans.md](features/pricing-plans.md) |
| Platform billing (PeopleNIT bills schools) | P1 | [features/P1-platform-billing.md](features/P1-platform-billing.md) |
| Student fee profile, monthly invoices, fee settings (P2b) | P2 | [features/P2-student-fees.md](features/P2-student-fees.md) |
| Invoice/receipt print designer, Bangla PDFs | P3 | [features/P3-print-designer.md](features/P3-print-designer.md) |
| Dues grid, defaulter reminders, reports, restrictions | P4 | [features/P4-dues-reports.md](features/P4-dues-reports.md) |
| SMS credits wallet | P5 | [features/P5-sms-credits.md](features/P5-sms-credits.md) |
| Module switches (Settings > Modules) | T0 | [features/T0-module-switches.md](features/T0-module-switches.md) |
| Donations, Zakat and Sadaqah | T1 | [features/T1-donations.md](features/T1-donations.md) |
| Character (akhlaq) scoring and badges | T2 | [features/T2-character-badges.md](features/T2-character-badges.md) |
| Family profile, pay all children | T3 | [features/T3-family-profile.md](features/T3-family-profile.md) |
| Admissions CRM extras | T4 | [features/T4-crm.md](features/T4-crm.md) |
| Trash and restore (30-day bin) | T5 | [features/T5-trash-restore.md](features/T5-trash-restore.md) |
| Custom roles, permission editor, branch scoping | T6 | [features/T6-permissions-branches.md](features/T6-permissions-branches.md) |
| General ledger, cash book, income vs expense | T8 | [features/T8-ledger.md](features/T8-ledger.md) |
| Parent-teacher appointments | T9 | [features/T9-appointments.md](features/T9-appointments.md) |
| Website builder (drag-and-drop, Liquid modules) | Features v4 | [plans/FEATURES_V4_PLAN.md](plans/FEATURES_V4_PLAN.md) |
| Earlier work: redesign, Wave A/C, SaaS extras, auth upgrade | Launch | [LAUNCH_PLAN.md](LAUNCH_PLAN.md) |
| Security hardening + set-password link for approved schools | P6, P7 | [features/P6-security.md](features/P6-security.md) |
| Legal pages (Terms, Privacy, Refund) + consent checkbox | P6 | `frontend/src/pages/legal/` |
| Principal "Today" screen | Strategy | `frontend/src/pages/today/` |
| Hifz tracker + Madrasa mode switch | T15 | [features/T15-hifz.md](features/T15-hifz.md) |
| Parents pay fees by bKash/Nagad and submit the TrxID; staff approve/reject | P1b | [features/P1b-fee-trx-submissions.md](features/P1b-fee-trx-submissions.md) |
| Blockers and security bugs (22 tracker IDs, 35 API tests) | Track A | [plans/PLATFORM_COMPLETION_PLAN.md](plans/PLATFORM_COMPLETION_PLAN.md) |
| File uploads and storage (25 MB, local or Cloudflare R2, browser image compression) | T16 / Track B | [features/T16-file-storage.md](features/T16-file-storage.md) |
| Property engine (custom properties on 26 objects, 20 types, Settings → Properties, activity timeline) | T17 / Track C | [features/T17-properties.md](features/T17-properties.md) |
| UAT bug fixes: 25 fixed + 1 partial, 16 API tests; 6 need an owner decision | Track F | [qa/BUG_TRACKER.csv](qa/BUG_TRACKER.csv) |
| TrxID rejection notice to parents; AI settings per task, usage/cost with monthly cap, Bangla quality check | Track H | [features/H-ai-config.md](features/H-ai-config.md) |
| Bangladesh default fields: student/guardian/staff/institution/subject/result/fee/leave/payroll/Hifz columns and forms, 24 API tests | Track D | [CODEMAP.md](CODEMAP.md) (Teacher/staff Bangladesh details) |
| List data tools: filters on any field or property, saved views, bulk edit/export/delete, Students import wizard (students, guardians, enquiries) | Track G | [features/TG-data-tools.md](features/TG-data-tools.md) |
| Bangla for every UI string (~1,030 new; coverage check `node frontend/scripts/i18n-missing.cjs` reports 0 missing) | Track L (strings) | `frontend/src/i18n/bn.missing.ts` |
| Staff/teacher record page `/staff/:userId` (overview, BD details, classes & subjects, attendance, leave, payroll, documents, timeline) + Associations panel on student profiles, 18 API tests | Track E | [features/E-record-pages.md](features/E-record-pages.md) |
| UAT minor/cosmetic batch: 52 of 57 open bugs fixed (15 duplicates), 9 API tests | UAT | [qa/BUG_TRACKER.csv](qa/BUG_TRACKER.csv) |
| Today screen: pending parent TrxIDs, families overdue, one `GET /today/summary` call, 12 API tests | Strategy | [features/today-followups.md](features/today-followups.md) |
| Day 1 in 10 minutes: quick start `/onboarding/quick-start` (type → template → first student → attendance → fee), "Your first day" dashboard card, 59 API tests (merge `f7fad23`, live 2026-12-21) | Gap A | [features/day-one.md](features/day-one.md) |
| Phone bottom bar (Home + 2 job tabs + More, follows role/module/permission) and parent loop: "N absent — send SMS?" after attendance, "Published — notify parents?" after results, honest counts, no double sends (merge `3a0f9a2`, live 2026-12-21) | Gap C+D | [features/mobile-nav-parent-loop.md](features/mobile-nav-parent-loop.md) |
| Admit cards (2/4 per A4, English/Bangla/both, routine, QR, unpaid-fee block) and seat plan (rooms, auto-seat by roll or mixed classes, move/swap, room and door sheets); module `admit_cards`, permission `admitCards`, migration `20261221130000_admit_card_seat_plan` (merge `f61fd63`, live 2026-12-21) | Gap F | [features/F-admit-cards-seat-plans.md](features/F-admit-cards-seat-plans.md) |
| Coaching mode (module `coaching`, off by default; on for the coaching quick-start template): batches with seat limits, many batches per student, one-time/instalment course fees through the normal invoice engine, enrol from a CRM lead, opt-in instalment SMS reminders, tutor pay report; migration `20261221150000_coaching_mode` (merge `f5e0559`, live 2026-12-21). Deferred: lead SMS follow-up, branch scoping, tutor pay → payroll, per-batch attendance | Gap B | [features/coaching-mode.md](features/coaching-mode.md) |
| Receipt screenshot on parent TrxID payments + TrxID format warning for staff (bKash/Nagad/Rocket), also on platform billing; migration `20261223130000_trx_receipt` (merge `9b78c78`, not yet released) | Wave 2026-12-23 | [features/trx-receipt.md](features/trx-receipt.md) |
| AI fee recovery: one SMS draft per overdue family, staff approve and send, shared 7-day reminder gap, Today card; migration `20261223131000_ai_fee_recovery` (not yet released) | Wave 2026-12-23 | [features/ai-fee-recovery.md](features/ai-fee-recovery.md) |
| Event RSVP (Going/Maybe/Not going + headcount, deadline, capacity) and volunteer slots, staff list/CSV/reminder; migration `20261223134000_event_rsvp` (merge `e2da521`, not yet released) | Wave 2026-12-23 | [features/event-rsvp.md](features/event-rsvp.md) |

## In progress

- **Next features wave (2026-12-23):** plan [superpowers/plans/2026-12-23-next-features-wave.md](superpowers/plans/2026-12-23-next-features-wave.md). Merged: trx-receipt, ai-fee-recovery, event-rsvp, security fixes S1–S8 ([features/sec-fixes.md](features/sec-fixes.md)). Tutor payouts merged `bf2cb06` ([features/tutor-payouts.md](features/tutor-payouts.md); module off by default). Security review follow-ups merged ([features/sec-fixes-2.md](features/sec-fixes-2.md)). Class discussions merged ([features/class-discussions.md](features/class-discussions.md)). Report builder merged ([features/report-builder.md](features/report-builder.md)). School groups merged `b70f5fa` ([features/school-groups.md](features/school-groups.md)); **all 8 wave features merged**. Now: full audit. Money-flow review found 12 important issues (bulk invoicing double-bill race, one TrxID on two invoices, double/uncapped subscription refund, payroll bank→cash in ledger, etc.); all 16 fixed and merged `107c408` ([features/money-fixes.md](features/money-fixes.md), no migration). Page walk: desktop EN 6 roles clean after fixes (super admin fixed `e8eb65a`); phone EN 5 roles 740 visits clean; desktop BN all 6 roles: 0 errors; two translation passes added ~650 Bangla entries ([bn.bnAudit.ts](../frontend/src/i18n/bn.bnAudit.ts)). Still English in BN: backend-written text (AI executive summary/risk lines, system health warnings, "ID cards are not issued for this account type"). Owner decision pending: public website results show unpublished exams after their end date (schools with public results on). Prod `TRUST_PROXY` stays `true` until the hop count is measured. Earlier list: ([plans/AUDIT_2026-12-23.md](plans/AUDIT_2026-12-23.md)), tutor payouts, class discussions, report builder, school groups.

Plan: [plans/PLATFORM_COMPLETION_PLAN.md](plans/PLATFORM_COMPLETION_PLAN.md). Tracks run one at a time (the owner's PC is slow), Next: the L UI pass (D, G, L strings and E merged 2026-12-13).

- **E2E browser test 2026-12-16 (Track J, part):** new madrasa from apply → approve → setup → admit → fees → attendance → Hifz → parent portal works; 12 new bugs B118–B129, major: B118 (admission guardian has no login, Add User duplicates it), B119 (approval says email sent when it failed), B120 (past-due invoices never Overdue without background jobs). Report: [qa/E2E-2026-12-16.md](qa/E2E-2026-12-16.md). Not yet covered: exams, parent TrxID payment, teacher/student portals, Bangla mode. **Update:** B118 closed by design (parents use the student's login); B119–B129 fixed on `Habib` (not yet released). Brevo now has the Render IP authorised. **2026-12-17:** public front page at `/` built, v3 now shows every feature (AI, admissions CRM, website builder, chat, 66-feature grid), with real app screenshots from the showcase school; B131 (AI overview ৳0 due) fixed (not yet released); front page v5 (animated showcase, lightbox, searchable features) plus Unslop polish (bilingual section labels) done, not yet released. **Black-and-red rebrand (FairLaunch style) done on `Habib`, not yet released:** whole app + front page on ink `#0a0a0a` and red `#e5241d`, pill buttons, Clash Display / General Sans; orange retired (guard `scripts/check-brand.cjs`). App i18n gaps seen while capturing: fees page headings, the exam result page and the students list (table headings, filters, Add Student) are partly English in Bangla mode; B130 found and fixed; B120, B122, B125–B130 checked in the browser.
- **Gap review big moves (2026-12-20/21):** A, B, C+D and F all merged and live in production since 2026-12-21 (main `7405e36`). Owner decisions in each feature doc. Left from the review: E upgrade page done earlier (27f1aed); G online MCQ tests later.
- **UAT leftovers:** B109 (campaigns stuck "Sending" after a restart with background jobs off) still open. Owner decisions: B046, B053, B067, B069, B094, B017, B032 (GR number held until approval needs an application-number field). See the tracker.

## Strategy (2026-11-30)

- Team brief: https://claude.ai/artifact/91DWAA9ed9gHYnEDnxyKAu. Research: [research/competitors-2026-11.md](research/competitors-2026-11.md), [research/market-gtm-2026-11.md](research/market-gtm-2026-11.md).
- MVP has **no paid bKash merchant gateway and no WhatsApp API** (cost). Payments stay manual TrxID + approval.
- Biggest product gaps vs local madrasa rivals: ~~Hifz tracker~~ (done, T15) and **offline use**.

## Parked branches

- `wip/ai-attendance`: AI lesson builder + device (ZKTeco) attendance, unfinished (1 commit, 2026-10-16).
- `wip/p3-p6`: leftover P3 print designer + P6 security work, unfinished (1 commit, 2026-11-28). P3 itself is done on Habib.
- `wip/t6-permissions`: older T6 attempt (2026-10-30); superseded by the finished T6 on Habib.
- `hotfix/users-tenant-isolation`: user-list tenant fix (2026-09-29); same fix already on Habib (`c2b1dd1`).
- `private-with-env`: copy that includes backend/.env, private repo only. Never push to a public remote.
- `dev`: shared deploy branch, last updated 2026-10-02; behind Habib.
- `main` (remote `mine`, deploys production): release 2026-12-23 `e8f675b` (web push + Android app, launch walk fixes). Before that 2026-12-21 `257fa37`; earlier `21d09e9` (Habib up to the sign-in redesign; first deploy that day `7405e36`). Previous: 2026-12-16 `0f7c939`.
- Remote only: many `dependabot/*` upgrade branches, `fix/ci-nagad-padding-and-deploy-preflight`, `saimon`. Not reviewed.

## Next up

0. Finish T16 file uploads (then a screenshot upload for P1b TrxIDs); then the first acting AI skill (overdue fee recovery by SMS). Legal follow-up: store consent timestamp + policy version server-side; Turnstile widget on /apply before setting `TURNSTILE_SECRET_KEY`.
1. Check the P1b TrxID formats against real bKash/Nagad receipts. (Paid bKash gateway deferred until after MVP.)
2. Remaining tracks from the Islamic/ops plan: T7 tutor payouts, T10 class discussions, T11 event RSVP, T12 shared mailbox, T13 report builder, T14 school groups.
3. Later: online fee payment into each school's own merchant account.
4. Rest of launch hardening: error monitoring, tested backups, lawyer review of legal pages. (Security part of P6 done 2026-11-30.)

## Web push + Android app (released to production 2026-12-23, main `e8f675b`)

- Done: push notifications (server + phone), Android app files ready for Play Store, icons, `/delete-account`. See [features/push-and-android.md](features/push-and-android.md).
- **Released 2026-12-23.** Owner to finish: paste the three keys from `%USERPROFILE%\peoplenit-keys\VAPID-KEYS-PRODUCTION.txt` into Render `peoplenit-sms-prod` → Environment; check `BACKGROUND_JOBS` there is not `false` (otherwise push, SMS and email alerts stay queued); fill the legal placeholders; install the APK (also in the owner's Google Drive).
- **Release order (for reference):** set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` on Render prod (fresh keys, never change them later), deploy the backend (migration runs on start), then the frontend.
- **Owner to do:** install `peoplenit-keys\build\peoplenit-sms-1.0.0.apk` on a phone once; back up `%USERPROFILE%\peoplenit-keys` (upload key + passwords); create the Play developer account and follow [android/PLAY_STORE.md](android/PLAY_STORE.md); fill the legal placeholders (the deletion page uses them).
- **Production findings 2026-12-21 ([deploy/ALWAYS_ON.md](deploy/ALWAYS_ON.md)):** cold start 42.5 s (server asleep) → set up the free UptimeRobot monitor on `/health`; warm requests lose ~190 ms to server↔database/Redis distance → check Render, Neon and Upstash regions; check the test service is not eating prod's 750 free hours; check `STORAGE_PROVIDER` on prod is `s3` (local disk is wiped on every restart).
- **Launch walk 2026-12-22 (local, Playwright headless Chrome):** every route as admin, teacher, student and super admin on desktop, plus a phone-sized set on an Android phone profile; production build checked for manifest, icons, service worker + push-sw, assetlinks, opt-in card and offline shell. Fixed: teacher "Teacher Timetable" was access-denied; offline toast covered the front page for visitors; admission form key warning. Front page: FAQ "Is there a phone app with alerts?" + Google Play badge that appears once `PLAY_STORE_URL` is set in [frontend/src/lib/appLinks.ts](../frontend/src/lib/appLinks.ts). Known, left: super admin opening school pages by URL gets errors (no school; not in its menu); `/settings` for super admin returns 500 from `/institution/website`; signed-out visitors offline see a blank page.

## Owner decisions made 2026-12-21

- **Free plan check (done 2026-12-21, read-only query in Neon):** production has three plans: `legacy` (2026-11-28), `standard` and `free` (both created by the 2026-12-21 deploy). No school is on any of them yet, so the Free locks touched no existing school.
- **Coaching:** no SMS follow-up for leads who haven't enrolled (revisit when a centre asks). Tutor pay stays a monthly report with CSV, not posted into payroll.
- **Results:** families are notified when results are published, not during marks entry.
- **Admit cards:** the QR is a verify link like ID cards (live 2026-12-21, `/verify/admit/<token>`). Cards printed before then keep the old plain-text QR; reprint them.
- **Custom domain:** the app runs on `school.takesolutiontoday.com` and `peoplenit-sms-live.vercel.app`. `ALLOWED_ORIGINS` on Render now includes the vercel.app address, so both sign in. **`BACKGROUND_JOBS=true` on Render prod since 2026-12-21** (owner says every backend is now theirs; `peopleitsms-6b0h` is not in the owner's Render account). Prod is on Render's free instance, which sleeps after inactivity, so scheduled jobs only run while it is awake; a paid instance fixes that.
- **Quick start templates:** approved by the owner as built (2026-12-21).
- **Always on:** stay on Render's free plan; keep it awake with a free uptime monitor (no paid Starter).
- **Android app:** one app for everyone, same as the website (Trusted Web Activity, not Flutter), opening `school.takesolutiontoday.com`; push notifications; Play account later by the owner.

## Waiting on owner decisions

- **Before next production deploy (P6):** distinct `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`, `ENCRYPTION_KEY` (keep the current one if 2FA is in use), `QR_SECRET`, `EMAIL_WEBHOOK_TOKEN` if Brevo is on; the server will not start without them. Render test service: run a Blueprint sync so `ENCRYPTION_KEY` is generated.
- **Legal pages:** fill company legal name, address, support phone/email, refund windows in `frontend/src/pages/legal/legalContent.*.ts`; lawyer review; then set `LEGAL_DRAFT=false`.
- **Strategy:** flat tiers vs per-student pricing; iDEA grant; ask bKash about an Education Fee listing; next countries.

- **P1 platform billing:** issuer address/phone/email on invoices; bKash merchant keys
- **P5 SMS credits:** welcome credits, pack prices, backup SMS provider. **Provider: sms.bd, live in production since 2026-12-16** (adapter `SMSBD`; Render prod has `SMS_ENABLED=true`, `SMS_PROVIDER_PRIMARY=SMSBD`, `SMSBD_API_KEY`). Owner to do: recharge (balance ৳2.10 on 2026-12-16), apply for a masking sender ID and then set `SMSBD_SENDER_ID`. Queued SMS (reminders, notifications) send now that `BACKGROUND_JOBS=true` on prod (2026-12-21).
- **T6 permissions:** who sees unassigned enquiries; lock billing & SMS purchase to admin only; approvals screen
- **T8 ledger:** stock-purchase double counting; attachment storage
- **T9 appointments:** SMS on/off default, Bangla SMS, booking cut-off and window defaults, walk-in booking
- **Payments:** SSLCommerz needs ~25,000 BDT, so start with manual bKash/Nagad TrxID (P1b) then bKash PGW

## Deploy status

- Local preview works (`sms_preview`).
- **Test site is live (2026-11-29):**
  - Frontend: https://peoplenit-sms.vercel.app (Vercel project `peoplenit-sms`, deployed from `frontend/` with `vercel deploy --prod`).
  - Backend: https://peoplenit-sms.onrender.com (Render service `peoplenit-sms`, branch `dev` of the private repo `habibdeveloper12/peoplenit-sms`).
  - Separate test Neon database and Upstash Redis; `BACKGROUND_JOBS=false`; email, SMS and real gateways are off; demo payments are on.
- **Incident (2026-11-28):** production `.env` values were briefly pasted into that Render service, and it applied 16 additive migrations (T0 to P1b) to the production database. All changes are additive, so the old production code is unaffected. The service was suspended and then rebuilt with test-only values.
- Nothing goes to GitHub until the owner says so.
