# Event RSVP and volunteers (track `event-rsvp`)

## What it does
- An event can ask its audience to answer **Going / Maybe / Not going** with a headcount (adults + children).
- Optional **deadline** (`rsvpDeadline`) and **capacity** (`capacity`, counts the GOING headcount). Answers close at the deadline, or after the event's last day when there is no deadline. A GOING answer that would pass the capacity gets 422 "Full"; NOT_GOING is always allowed while answers are open.
- Optional **volunteer slots** (title + people needed). Audience members sign up or cancel; the last place can't be taken twice (conditional `UPDATE … SET filled = filled + 1 WHERE filled < needed`).
- Staff see counts (going / maybe / not going / no answer, headcount, families), the list, volunteers per slot, download a CSV, and send an in-app/push reminder to audience members who have not answered.
- **Parents act through the student login** (spec decision 2): a student account answers for the family, and also sees and may answer GUARDIANS events. Guardians with their own login answer too. Siblings answer on their own accounts; the staff "families" count groups GOING answers by `Family` when the school has families set up.

## Files
- Backend: `backend/src/modules/events/rsvp.dto.ts`, `rsvp.service.ts`, `rsvp.controller.ts`; changes in `event.routes.ts`, `event.controller.ts` (every event response carries `rsvp` + `volunteerSlots`), `event.service.ts` (`visibleAudiences`, `answerRoles`, slot checks on edit), `event.repository.ts` (slot create/sync), `event.dto.ts` (`rsvpEnabled`, `rsvpDeadline`, `capacity`, `volunteerSlots`).
- Notifications: new type `EVENT_RSVP_REMINDER` (IN_APP + PUSH) in `notifications.dto.ts`, `notifications.service.ts`, `templates.defaults.ts`; listed in Settings → Notifications (`frontend/src/pages/settings/settings.queries.ts`).
- Frontend: `frontend/src/pages/events/RsvpPanel.tsx` (audience), `RsvpManagePanel.tsx` (staff), `Events.tsx` (RSVP column, modal, form section), `api/event.api.ts`, `hooks/useEvents.ts`, `i18n/bn.eventRsvp.ts`.
- Schema: `Event.rsvpEnabled/rsvpDeadline/capacity`; models `EventRsvp`, `EventVolunteerSlot`, `EventVolunteerSignup`; enum `EventRsvpAnswer`. Migration `20261223134000_event_rsvp`.

## Routes (`/api/v1/events`)
| Method | Path | Who |
|---|---|---|
| PUT | `/:id/rsvp` `{ answer, adults, children }` | audience member (grid action `view`) |
| POST / DELETE | `/:id/slots/:slotId/signup` | audience member (grid action `view`) |
| GET | `/:id/rsvps`, `/:id/rsvps.csv` | ADMIN (grid action `edit`, elevatable) |
| POST | `/:id/rsvp-reminder` | ADMIN (grid action `edit`, elevatable) |
| POST / PUT | `/`, `/:id` | ADMIN; body takes `rsvpEnabled`, `rsvpDeadline` (ISO), `capacity`, `volunteerSlots [{ id?, title, needed }]` |

Outside the audience → 403. Another school's event or a slot of another event → 404. RSVP off / closed / full / bad headcount → 422.

## Permissions and module
- Part of the `events` feature (permission key `events`, no new module switch, as the plan says). Answering only needs to be in the audience; managing needs `events` edit (ADMIN by default).

## Tests
- `backend/tests/event-rsvp.test.ts` (API + real Postgres): audience 403, student answers a guardians event, RSVP off / past deadline 422, headcount validation, capacity "Full" + NOT_GOING allowed + one row per user, concurrent last-slot signup (exactly one wins), cancel frees the place, staff list / CSV / 403 for non-managers, reminder only to non-answerers, another school 404, slot edit rules.

## Known limits
- The app can't tell a parent from a child on a student login; a guardian with their own login and the student account of the same family may both answer (counted separately; "families" de-duplicates only through `Family`).
- Removing a volunteer slot on edit removes its sign-ups without notifying the volunteers.
- Reminders are in-app/push only (no SMS/email), like `EVENT_PUBLISHED`.
- Same user double-clicking "Sign up" on a slot with exactly one place left can get "Full" on the second click even though the first one signed them up.
