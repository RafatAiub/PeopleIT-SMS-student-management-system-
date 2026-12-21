# Admit cards and seat plans (gap review F)

Every Bangladeshi school prints admit cards and a seat plan before exams. Built 2026-12-20 on `feat/admit-card`.

## Where
- **Pages:** `/exams/admit-cards` ([AdmitCards.tsx](../../frontend/src/pages/exams/AdmitCards.tsx)), `/exams/seat-plan` ([SeatPlan.tsx](../../frontend/src/pages/exams/SeatPlan.tsx)); data layer [admitCards.api.ts](../../frontend/src/pages/exams/admitCards.api.ts); Bangla [bn.admitcard.ts](../../frontend/src/i18n/bn.admitcard.ts). Sidebar: Exam → Admit cards, Seat plan.
- **API:** `/api/v1/admit-cards` ([backend/src/modules/admit-cards](../../backend/src/modules/admit-cards)): routes, controller, service, dto, `admitCard.pdf.ts` (pdfkit), `admitCard.labels.ts` (English / Bangla labels, Bangla digits), `seatPlan.logic.ts` (pure seating and seat-number maths).
- **Models:** `ExamRoom`, `SeatPlan` (one per exam), `SeatAssignment`. Migration `20261221130000_admit_card_seat_plan`.
- **Gates:** plan feature `exams` (requireFeature + PlanRouteGate via the `/exams` prefix), module `admit_cards` (default on), T6 permission `admitCards` (view, create, edit, delete, export). Teacher default: view + export. Writes (rooms, generate, move, delete) are ADMIN / SUPER_ADMIN only.
- **Tests:** `backend/tests/admitcard-logic.test.ts`, `backend/tests/admitcard-api.test.ts`, `backend/tests/admitcard-verify.test.ts` (QR verify link); walker coverage in `permissions-logic.test.ts`; module list in `module-switches.test.ts` and the frontend `modules-logic` / `permissions-logic` tests.

## What it reuses (and why it doesn't use the designers)
- **Exam routine:** the card's subject table is read from `ExamTimetable` (the existing Exam Timetable page). No second routine.
- **Fee restriction:** `checkFeature(..., 'ADMIT_CARD')` from fee-dues, so the existing "Block admit card" switch and manual blocks / exemptions apply.
- **PDF stack:** pdfkit with `utils/pdfHeader` (logo, school header) and `utils/pdfFonts` (Bangla shaping), same as the report card. The QR uses the `qrcode` package already used by ID cards.
- **Not reused:** the ID card designer makes CR80 card templates and the P3 print designer covers invoices and receipts only. An admit card needs a variable-length routine table on half or quarter of an A4 page, which neither designer can lay out. A school-designed admit card template is a possible later step (see "Open").

## Endpoints
| Method | Path | Right |
|---|---|---|
| GET | /rooms | view |
| POST / PUT / DELETE | /rooms, /rooms/:id | create / edit / delete (ADMIN) |
| GET | /exams/:examId/students?classId&sectionId | view: candidates with seat and fee block |
| GET | /exams/:examId/pdf?classId&sectionId&studentIds&perPage=2\|4&lang=en\|bn\|both | export: admit cards PDF |
| GET / POST / DELETE | /exams/:examId/seat-plan | view / create / delete |
| PUT | /exams/:examId/seat-plan/move `{studentId, roomId, seatNo}` | edit (ADMIN): move or swap |
| GET | /exams/:examId/seat-plan/pdf?type=list\|door&roomId | export |
| GET | /verify/:token | **public, no login** (QR verify link; global anonymous rate limit) |

## Rules
- **Students:** ACTIVE, not trashed, in the exam's classes (all classes when the exam lists none), sorted class level → class → section → roll (numeric first). Every query is scoped by `institutionId`; classes are checked through their branch's institution, and branch-limited staff are narrowed by the T6 branch middleware on Student reads. Exams have no branch of their own.
- **Admit card:** school name + logo, exam + session, name, ID, class/section, roll, seat (when a plan exists), photo (data URL or http(s) only; otherwise an empty photo box), the class's exam routine (cut to fit with "+N more"), two signature lines (class teacher, head of institution) and a small QR between them holding the verify link (see below).
- **Language:** `lang=both` (default) prints "Name / নাম" labels and "Bangla / বাংলা" subjects; `en` prints English only; `bn` prints Bangla labels, the subject's Bangla name (English when none), Bangla day names and Bangla digits in dates, times, roll and seat number. Student and school names print as stored.
- **Fee restriction:** when `FeeDuesSettings.blockAdmitCard` is on (or a student is manually blocked), blocked students are left out of the PDF (`X-Admit-Card-Skipped` header counts them) and shown with the reason on the page. Asking only for blocked students → 403 `FEE_RESTRICTED`.
- **Seat plan:** rooms in the chosen order, row → bench → seat. Mixing puts a different class on each seat of a bench while one is left (two sections of one class count as one class); when only one class remains it still seats everyone and reports `sameClassBenches`. If the rooms are too small the plan is refused (400) and nothing is saved. Regenerating replaces the plan (manual moves are lost).
- **Manual move / swap:** on the Seat plan page an admin clicks a student, then clicks another seat. An empty seat moves the student there; a filled seat swaps the two. Rooms not yet in the plan appear as "Move to <room>" buttons (seat 1). The target room must belong to the school and the seat number must be inside it (400 otherwise). The swap runs in one transaction, parking the moving student on seat 0 so the unique (plan, room, seat no.) index never clashes.
- **Rooms:** a room used by a plan cannot be deleted or shrunk below its highest used seat.

## QR verify link (owner decision 2026-12-21)
- **QR content:** `${FRONTEND_URL}/verify/admit/<studentId>.<examId>.<sig>`. `sig` = first 16 base64url chars of HMAC-SHA256(`QR_SECRET`, `PA1|institutionId|studentId|examId`) ([admitCard.token.ts](../../backend/src/modules/admit-cards/admitCard.token.ts)); `QR_SECRET` falls back to a key derived from `JWT_ACCESS_SECRET` (same `getQrSecret()` as QR check-in). No database row, no migration. Tokens don't expire; rotating `QR_SECRET` voids every printed card. QR size and position on the card are unchanged (rendered at 240 px, error correction L, so the modules stay as large as possible).
- **Check:** `GET /api/v1/admit-cards/verify/:token` ([admitCard.public.routes.ts](../../backend/src/modules/admit-cards/admitCard.public.routes.ts), mounted before the signed-in router like the ID card pair). The student is read by id (trashed rows included), then the signature is checked with that student's `institutionId`, so a token from school A never validates for school B and any edit fails (404, no data). The exam is read only inside the same institution. Bad shape → 422.
- **Answer:** `status` (`VALID`, `EXAM_DELETED`, `STUDENT_INACTIVE` for inactive or trashed students), `institution {name, logoUrl}`, `student {name, photoUrl, className, sectionName, roll}`, `exam {name, startDate, endDate}` or null. No ids, phone, guardian or fees.
- **Page:** `/verify/admit/:token` ([VerifyAdmitCard.tsx](../../frontend/src/pages/exams/VerifyAdmitCard.tsx)), public, same layout as the ID card verify page, English / Bangla switch; green "Valid admit card" or red "Not valid" with the reason. Not behind the `admit_cards` module switch, so cards already printed still verify if a school later turns the module off.
- Cards printed before this change keep the old plain-text QR; reprint to get the link.

## Open (owner decisions)
- A school-designed admit card layout (colours, extra fields) via a template designer: not built; the card uses a fixed ink layout.
