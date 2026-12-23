# AI fee recovery (track `ai-fee-recovery`)

Spec: `docs/superpowers/specs/2026-12-23-next-features-wave-design.md` §2. Plan: Task 2.

## What it does

AI → **Fee recovery** (`/ai/fee-recovery`) shows "N families owe ৳X overdue". **Prepare reminders** drafts one SMS per family that owes overdue fees (one family = one primary-guardian phone, so siblings get one SMS with their names joined and the amounts summed). Staff read and edit each SMS (character and SMS-segment count shown), then **Approve & send**, **Approve selected** or **Approve all** (the one red button). A confirm dialog shows how many SMS credits it will use. Approval sends at once through the fee-dues SMS sender, charged to the school's SMS credits. Nothing is ever sent without a person approving.

- "Owing" means what the dues page means (`listDefaulters`: past-due, unpaid invoices of active students).
- Skipped when preparing: no guardian mobile (`NO_PHONE`), owing less than the minimum (`BELOW_MIN`, default ৳1), or a fee SMS inside the reminder gap (`RECENTLY_REMINDED`, default 7 days).
- **One shared gap.** `StudentFeeStatus.lastRemindedAt` (plus any SENT SMS row in `FeeDuesReminderLog`) is the "last fee SMS". The dues page already sets it; AI sends set it for every child of the family; coaching instalment auto-reminders now skip a student reminded inside the gap and set it when they send.
- A second prepare reuses open drafts (DRAFT or a failed APPROVED) for the same family; no duplicates. Prepare runs under a per-school advisory lock (a parallel prepare gets 409).
- **Send safety.** Each draft is claimed with a conditional update before its SMS goes out (DRAFT → APPROVED; for a retry, the failed draft's `sendError` → null). Two staff approving at once send each SMS once. Sent → `PUBLISHED`. Not sent (no credits, SMS off, gateway error) → stays `APPROVED` with `sendError`; "Try again" retries. If the family has paid everything since the draft was made, it is closed (`REJECTED`, `PAID_SINCE`) and not sent.
- **AI use.** One `runAi` call per prepare writes a message *template* with placeholders `{students} {amount} {school} {days}`; the code fills in names and amounts, so the model never sees or invents figures. AI off, over the monthly limit, or a template that drops a placeholder or contains its own digits → the built-in template (English/Bangla × formal/friendly/urgent).
- **Auto-prepare** (setting, default off): about 09:00 Dhaka, BACKGROUND_JOBS only, schools with AI in their plan; prepares drafts, never sends. Drafts are created as the school's first active ADMIN.
- The AI review queue (`/ai/review`) approve button on a `fee_recovery` draft sends too (same claim).
- Today page: "Chase overdue fees" card (families owing + reminders waiting / failed) linking to the page.

## Settings (per school, `AiSettings.feeRecovery` JSON)

`autoPrepare` (false), `minDaysBetween` (7, 0–90; 0 = no gap), `minAmount` (1), `language` (`bn`), `tone` (`formal`).

## Files

- Backend: `backend/src/modules/ai/feeRecovery.logic.ts` (pure: grouping, skip rules, template), `feeRecovery.service.ts` (prepare, overview, approve/send, reject, auto-prepare), `feeRecovery.scheduler.ts`; changes in `ai.routes.ts`, `ai.controller.ts`, `ai.dto.ts`, `ai.service.ts` (`approveDraft` → send for `fee_recovery`), `ai.settings.logic.ts` / `ai.settings.service.ts` (settings), `fee-dues/reminders.service.ts` (`sendOneReminder`, `markReminded`, `lastRemindedMap`), `coaching/coaching.reminders.ts` (shared gap, `recentlyReminded` count), `server.ts` (scheduler), `permissions/permissions.catalog.ts`.
- Frontend: `frontend/src/pages/ai/FeeRecoveryPage.tsx`, `feeRecovery.api.ts`, `pages/today/FeeRecoveryTodayCard.tsx`, `i18n/bn.feeRecovery.ts`; route in `App.tsx`, AI group in `Sidebar.tsx`, `lib/permissions.ts` mirror + route permission, coaching `ReminderDialog.tsx` shows the "waiting for the gap" count.
- Schema / migration `20261223131000_ai_fee_recovery`: `AiDraft.sendError`, `AiDraft.meta` (family snapshot), index `AiDraft(institutionId, feature, status)`, `AiSettings.feeRecovery`.

## Routes (`/api/v1/ai`, behind `requireFeature('ai')`, roles SUPER_ADMIN / ADMIN / ACCOUNTANT)

| Method | Path | Right |
|---|---|---|
| GET | `/fee-recovery` | `aiFeeRecovery.view` — summary, settings, open drafts, last 50 sent/closed |
| GET | `/fee-recovery/card` | `aiFeeRecovery.view` — `{ pending, failed }` for Today |
| POST | `/fee-recovery/prepare` | `aiFeeRecovery.create` |
| POST | `/fee-recovery/approve` `{ draftIds, edits? }` | `aiFeeRecovery.approve` — `{ sent, failed[], alreadyDone, paidSince }` |
| POST | `/fee-recovery/:id/reject` | `aiFeeRecovery.approve` |
| PUT | `/fee-recovery/settings` | `aiFeeRecovery.edit` (422 on bad values) |

Permission `aiFeeRecovery` (view / create = prepare / edit = settings / approve = approve & send). ADMIN always; ACCOUNTANT by default. Module: the existing AI plan feature (`ai`); AI feature key `fee_recovery` (task GENERAL).

## Tests

- `backend/tests/ai-fee-recovery-logic.test.ts` (pure): grouping, skip rules, templates, settings parser.
- `backend/tests/ai-fee-recovery.test.ts` (DB, SMS mocked): prepare/skip counts, no duplicates, overview, tenancy (404) and teacher (403), credit shortage → APPROVED + sendError → retry with edit, parallel approve sends once, every child stamped, AI-reminded families skipped, coaching respects and sets the gap, settings 422/403, reject, review-queue approve sends once.
- `backend/tests/coaching-reminders.test.ts` updated: the DUE and OVERDUE instalments of one student are no longer both texted inside the gap.

## Known limits

- The gap is per student; the dues page's manual "Send reminders" still sends when staff ask (it only sets the gap), and it texts siblings separately as before.
- If the server dies between claiming a draft and recording the send result, the draft stays `APPROVED` without an error and cannot be retried from the page (it shows "Sending…"); no SMS is sent twice.
- Drafts keep the amount from when they were prepared; the SMS text is not re-rendered at send time (the paid-in-full case is caught).
- At most 5,000 owing students read and 500 drafts created per prepare.
