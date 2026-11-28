# T9: Parent–teacher appointments (অভিভাবক–শিক্ষক সাক্ষাৎ)

Module key: **`appointments`** (optional module, **on by default**). Switch it off in **Settings → Modules → Optional modules**. While it is off:
- the **Meetings** menu, the `/appointments` page, the **Meetings** tab on the student profile and **Settings → Appointments** disappear;
- every `/api/v1/appointments` route answers **403 `MODULE_DISABLED`**;
- the reminder job skips that school.

## How to use

### Admin: set up once (Settings → Appointments)
| Setting | Default | What it does |
|---|---|---|
| Guardians can book | on | Guardians book from their portal |
| Students can book | off | For older students; they book for themselves |
| Confirm bookings automatically | on | Off = each booking waits until the teacher accepts or declines |
| No meetings on school holidays | on | Days in **Holidays** (weekly offs, government and school holidays) offer no weekly slots. PTM days are always open |
| Cancel or change up to (hours before) | 12 | After this, families must call the school. Staff can always cancel |
| Booking opens (days ahead) | 30 | How far ahead families can book |
| Reminders 24 h and 1 h before | on | Sent only for confirmed meetings |
| In-app / Email / SMS to guardians | on / on / **off** | Channels for confirmations, cancellations and reminders. SMS uses the school's SMS credits (P5); staff never get SMS |

Every admin change (settings, someone's availability, days away, PTM days, cancelling, accepting/declining, outcomes) is written to the audit log as `appointments.*` (for example `APPOINTMENT_SETTINGS_UPDATED`, `APPOINTMENT_PTM_CREATED`).

### Teachers: publish free times (Meetings → Availability)
1. **Add time**: day of the week, from/to, meeting length (10–60 min), families per slot (usually 1), and where — a room at school or an online link (`https://…`).
2. **Days away**: add a single day or a range (leave, training). Those days offer no slots, PTM day included. If bookings already exist on those days you are told how many, so you can cancel them.
3. Admin and management can do the same for **any teacher** by picking the teacher at the top.

### Admin: PTM day (Meetings → PTM days)
**New PTM day**: title, date, from/to, meeting length, place, and the teachers (or **Select all**). The page shows how many slots that makes. On that date each chosen teacher offers **only** the PTM slots (their weekly times are replaced for the day). A PTM day is open even on a weekly off or holiday. A PTM day with active bookings can't be deleted until they are cancelled.

### Guardians: book (Meetings → Parent–teacher meetings)
1. Pick the child (if more than one), then a teacher. Only the child's **class teacher** and the **subject teachers in the timetable for the child's section** are listed.
2. Pick a day and a free time, a reason, and an optional note for the teacher.
3. **Book meeting.** With auto-confirm it is confirmed at once; otherwise it shows *Waiting for teacher*.
- One active booking per family per teacher per day.
- **Change time** and **Cancel** work until the cut-off; after that the card says to call the school.
- **Add to calendar** downloads an `.ics` file (Google Calendar, Outlook, iPhone) with a 1-hour alarm.

### Teachers: on the day (Meetings → Meetings)
- Day or week view; managers can see all teachers or one.
- **Accept / Decline** waiting requests (when auto-confirm is off).
- After the start time: **Attended** or **No-show**.
- **Notes**: private notes after the meeting. Families never see them. On the student profile → **Meetings**, managers see every note; a teacher sees notes only for their own meetings.
- Guardian name and phone (tap to call) are on each booking.

### Notifications (Bangla + English)
| Event | To | Channels |
|---|---|---|
| New booking | Teacher | In-app, email |
| Confirmed (auto or accepted) | Family | In-app, email, SMS* |
| Declined | Family | In-app, email, SMS* |
| Cancelled by family | Teacher | In-app, email |
| Cancelled by staff | Family | In-app, email, SMS* |
| Reminder 24 h / 1 h before | Family (+ teacher in-app) | In-app, email, SMS* |

\*SMS only when **SMS to guardians** is on. In-app and email are bilingual; SMS is English so it fits one 160-character segment (a Bangla SMS is 70 characters per segment). Schools can override any template (including a Bangla SMS) through the notification template overrides (`PUT /notifications/templates/:key/:channel`, as for every other notification). Each user can still opt out per channel in **Settings → Notifications → Parent–teacher meetings**. SMS results are honest (SENT / SKIPPED / FAILED, *insufficient credits*) via the P5 pipeline.

## How it works (for developers)
- Schema: section `// ── T9 Appointments ──` at the end of `schema.prisma`; migration `20261128130000_t9_appointments` (additive: 5 tables, 2 enums, back-relations on Institution/Teacher/Student).
- **Slots are computed, not stored** (`appointments.logic.ts → generateSlots`): weekly rules + PTM days − teacher days away − school holidays, in the school's time zone (`Institution.timezone`, default `Asia/Dhaka`; DST-safe via `Intl`). Past and full slots are hidden from families.
- **No double booking**: `createBooking`/`rescheduleBooking` run in a transaction holding `pg_advisory_xact_lock(hashtext('appt:<teacherId>:<date>'))` (sorted, so a two-day reschedule can't deadlock). Inside the lock the slot is re-generated, capacity is counted and the once-per-day rule (same booker **or** same student) is checked. Tested with four parents booking the same slot at once: exactly one wins, the rest get 409.
- **Reminders**: `appointments.scheduler.ts` runs every 5 minutes only when `BACKGROUND_JOBS=true`. Each reminder is claimed with a conditional `UPDATE … WHERE reminder24SentAt IS NULL` (or `reminder1SentAt`), and the notification dedupe key is `<appointmentId>:24h|1h`, so a second instance or re-run never sends twice. The 24 h reminder is skipped for bookings made less than 24 h ahead; the 1 h reminder replaces a missed 24 h one.
- API: `/api/v1/appointments` — `settings`, `teachers`, `my-teachers`, `availability`, `exceptions`, `ptm`, `slots`, `bookings` (+ `/mine`, `/:id/cancel|reschedule|decision|outcome|notes|ics`), `students/:id/history`.
- Tests: `tests/t9-appointments-logic.test.ts` (14) and `tests/t9-appointments.test.ts` (14).

## Not included (later)
- Staff booking on behalf of a family (walk-ins): staff can ask the family to book, or record notes afterwards.
- Automatic cancellation of existing bookings when a day away is added (staff are told the count instead).
- Waiting lists for full slots.
