# Today screen follow-ups: parent TrxIDs, family dues, one summary call

STATUS "Next up" item 0. The principal Today screen (`/today`, also on top of the ADMIN dashboard) now loads every counter with one request and shows two new things.

## What the principal sees

- **Parent bKash / Nagad payments to check** (new card): how many parent TrxID submissions are PENDING, plus the 3 newest with student, family, amount, provider and when they were sent. **Check TrxIDs** opens Fees → bKash / Nagad TrxIDs (`/fees?tab=trxids`). Only shown to people who can approve a TrxID (SUPER_ADMIN, ADMIN, ACCOUNTANT with fees → approve, the same right as `POST /fees/manual/submissions/:id/approve`).
- **Families with overdue fees** (new line in the Money card): "N families have overdue fees" with the total, linking to Fees → Dues → Defaulters.

## API

`GET /api/v1/today/summary`, for SUPER_ADMIN or ADMIN inside a school (the same people who can open `/today`); anyone else gets 403.

```jsonc
{
  "date": "2026-12-13",                       // school-local day
  "collectedToday": { "amount": 250, "payments": 1 },
  "monthFees": { "collectedThisMonth": 0, "billedThisMonth": 0, "collectedForThisMonth": 0 },
  "studentsOverdue": { "students": 5, "amount": 1620 },
  "familiesOverdue": { "families": 2, "amount": 1500 },
  "trxPending": { "count": 4, "latest": [{ "id", "studentName", "studentCode", "familyName", "amount", "provider", "trxId", "paidAt", "submittedAt" }] },
  "attendance": { "present", "absent", "late", "halfDay", "totalMarked", "percentPresent" },
  "staffAttendance": { "absent", "unmarked", "total" },
  "enquiries": { "uncontacted": 0 },
  "tasks": { "open", "today", "overdue" },     // the caller's own CRM tasks
  "leavePending": 0,
  "discountRequestsPending": 0,
  "onlineRegistrationsPending": 0,
  "accountSignupsPending": 0,
  "failed": []                                 // sections that threw; the rest still come back
}
```

- A section is `null` when the caller would not be allowed to call its original endpoint. Each one repeats that route's role list and T6 right (`today.service.ts`, `mayUse`). If the route is later opened to more roles, the sections still follow each source's rules.
- A section that throws is logged, set to `null` and named in `failed`. The frontend shows "—" or the card's error state for it.

## Rules

| Rule | Where |
|---|---|
| "Overdue" means the dues module's definition: not cancelled, not trashed, `dueAmount > 0`, `dueDate <= now`, active students in the caller's branches. The student count equals the Defaulters list total. | `duesCte` in `fee-dues/dues.service.ts`, reused by `overdueCounts` |
| A family counts when any of its students is overdue. Trashed families are excluded. A student belongs to at most one family, so amounts are never counted twice. | `overdueCounts` |
| Collected today matches the cash-book report: COMPLETED payments on the school-local `paidAt` date, scoped to the caller's branches | `collectedOn` |
| The TrxID count matches the Fees → TrxIDs tab badge. Like that tab, it is not branch-scoped. | `pendingTrx` |
| Attendance today is computed exactly like `/reports/admin-overview`, so it agrees with the dashboard under it | `attendanceToday` |
| Every query is scoped by `institutionId` | service |

## Not in the summary

The AI cards (high-risk students, absence streaks) still use their own calls. They score every student in memory, and putting them in the summary would make the cheap counters wait for them.

## Files

- Backend: `backend/src/modules/today/today.routes.ts` and `today.service.ts`, mounted at `/api/v1/today` in `app.ts`.
- Frontend: `pages/today/today.api.ts` (`useTodaySummary`, `useSection`), `TodayCards.tsx` (new `TrxCard`, family line), `TodayPage.tsx`. `pages/fees/InvoiceList.tsx` now opens the TrxID tab from `?tab=trxids`.
- Bangla: `frontend/src/i18n/bn.today.ts`.
- Tests: `backend/tests/today-followups.test.ts`.
- No schema change.
