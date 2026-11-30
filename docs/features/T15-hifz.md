# T15: Qur'an / Hifz tracker + Madrasa mode

Module key: **`islamic.hifz`** (already in the registry, off by default). Permission key: **`hifz`** (T6 catalogue). Branch: `feat/hifz`. Migration folder: `<timestamp after 20261128150000>_t15_hifz`.

## Contract changes
- `PUT /students/:studentId/paras/:para` also accepts `status: 'NOT_STARTED'`: it deletes that student's para row (undo a mistaken tap), returns `{ id: null, studentId, para, status: 'NOT_STARTED', completedAt: null, testScore: null, testedAt: null, note: null }`, and sends no notification.
- Permission catalogue: `hifz` sits right after `donations`. Actions view/create/edit/delete/export. TEACHER: all five; MANAGEMENT: view/create/edit/export; ACCOUNTANT, LIBRARIAN, TRANSPORT_OFFICER: none. Settings PUT and deleting halaqas/enrollments are ADMIN-only; deleting an entry is ADMIN or TEACHER (own halaqas).
- Teachers see only halaqas where they are the teacher; other staff with the right see all (branch-limited staff: their branches plus branchless halaqas). New notification type `HIFZ_PARA_COMPLETED` (in-app only, once per child and para).

## Why
Madrasas are a core segment. Both local madrasa rivals (Muhius Sunnah, Shakkhar) already track Hifz; we can't win madrasas without it (see `docs/research/competitors-2026-11.md`). The owner also wants **one "Madrasa mode" switch** that makes every madrasa feature appear.

## Part A: Madrasa mode (frontend only)
- **Settings → Modules**, top of the "Islamic / Madrasah" group: a master switch **Madrasa mode / মাদ্রাসা মোড** with the line "Turn on every madrasa feature at once" / "সব মাদ্রাসা ফিচার একসাথে চালু করুন".
  - Shown ON when every *entitled* `islamic` module is switched on; shows "2 of 3 on" / "৩টির মধ্যে ২টি চালু" when partial.
  - Turning it ON sends one `PUT /institution/modules` with every `islamic`-group key the school is entitled to set to `true` (a SUPER_ADMIN may send all of them). Group membership comes from `MODULE_REGISTRY` (`group === 'islamic'`), so future Islamic modules join automatically.
  - Turning it OFF needs an inline confirmation ("Hide all madrasa features? Your data is kept.") and then sets them all to `false`.
  - Individual switches keep working underneath.
- **First-time setup wizard** (`pages/onboarding/SetupWizard.tsx`): add "What kind of institution is this? School / Madrasa / Both". Madrasa or Both turns on Madrasa mode (same call). Skippable.
- No backend change: the existing PUT already accepts several keys at once.

## Part B: Hifz tracker

### Terms (keep Bangla consistent)
সবক **Sabaq** (new lesson) · সবকি **Sabqi** (recent revision) · মানজিল **Manzil** (older revision) · পারা **Para/Juz** (1–30) · সূরা Surah · আয়াত Ayah · হালাকা **Halaqa** (Hifz group) · ভুল mistakes · আটকানো hesitations · পারা পরীক্ষা para test · খতম completion.

### Data model (`schema.prisma`, own section at the END: `// ── T15 Hifz ──`)
All rows carry `institutionId` and every query is scoped by it.

| Model | Fields |
|---|---|
| `HifzSettings` | `id`, `institutionId @unique`, `config Json`, timestamps |
| `HifzHalaqa` | `id`, `institutionId`, `branchId?`, `name`, `nameBn?`, `teacherId?` (User), `scheduleNote?`, `active Boolean @default(true)`, timestamps. Index `institutionId`. |
| `HifzEnrollment` | `id`, `institutionId`, `halaqaId`, `studentId`, `startDate @db.Date`, `direction HifzDirection @default(BACKWARD)`, `status HifzEnrollmentStatus @default(ACTIVE)`, `completedAt?`, `note?`, timestamps. `@@unique([halaqaId, studentId])`. A student has at most one ACTIVE enrollment (enforced in the service). |
| `HifzEntry` | `id`, `institutionId`, `studentId`, `halaqaId?`, `date @db.Date`, `type HifzEntryType`, `status HifzEntryStatus @default(DONE)`, `fromSurah? Int`, `fromAyah? Int`, `toSurah? Int`, `toAyah? Int`, `para? Int`, `pages? Float`, `lines? Int`, `mistakes Int @default(0)`, `hesitations Int @default(0)`, `grade String?`, `note?`, `recordedById`, timestamps. `@@unique([studentId, date, type])`; indexes `[institutionId, date]`, `[halaqaId, date]`. |
| `HifzParaProgress` | `id`, `institutionId`, `studentId`, `para Int`, `status HifzParaStatus`, `completedAt?`, `testScore? Int`, `testedById?`, `testedAt?`, `note?`, timestamps. `@@unique([studentId, para])`. |

Enums: `HifzDirection { FORWARD BACKWARD }` (BACKWARD = start from para 30 / Amma, the usual order in Bangladesh) · `HifzEnrollmentStatus { ACTIVE PAUSED COMPLETED LEFT }` · `HifzEntryType { SABAQ SABQI MANZIL }` · `HifzEntryStatus { DONE NOT_READY ABSENT }` · `HifzParaStatus { IN_PROGRESS MEMORIZED TESTED }`.

Back-relations on existing models (Institution, Student, User, Branch) as single lines only.

### Qur'an reference data (backend, pure, tested)
`backend/src/modules/hifz/quran.data.ts`: 114 surahs `{ number, nameAr, nameEn, nameBn, ayahCount }` and the 30 juz start points `{ juz, surah, ayah }` (standard Hafs/Madani division). **Must be exact**: total ayahs 6,236; juz 1 starts 1:1, juz 30 starts 78:1; juz boundaries contiguous. Helpers in `hifz.logic.ts`: ayah index (1..6236) ↔ surah:ayah, ayahs in a range, juz of a position, % of Qur'an, validation of ranges.

### Settings (`HifzSettings.config`, defaults)
`{ usesSabqi: true, usesManzil: true, defaultDirection: 'BACKWARD', grades: [ {key:'MUMTAZ', label:'Excellent', labelBn:'মুমতাজ'}, {key:'JAYYID_JIDDAN', label:'Very good', labelBn:'জায়্যিদ জিদ্দান'}, {key:'JAYYID', label:'Good', labelBn:'জায়্যিদ'}, {key:'MAQBUL', label:'Pass', labelBn:'মাকবুল'}, {key:'REPEAT', label:'Repeat', labelBn:'পুনরায়'} ], notifyGuardianOnPara: true, dailySmsToGuardian: false }`. Daily SMS stays off by default because it spends the school's SMS credits.

### API: `/api/v1/hifz`
Router: `authenticate, setTenant, requireTenant, requireModule('islamic.hifz')`, then `rights('hifz')` per T6 conventions (GET = view, POST/PUT = create/edit, DELETE = delete, exports = export). The `/me` route is for STUDENT and GUARDIAN roles (guardian must be linked to the child; `?studentId=` picks the child).

**Teacher scoping:** a TEACHER sees and writes only halaqas where `teacherId` is them, unless their rights say otherwise (follow how character/attendance scope teachers). T6 branch scoping applies to halaqas with `branchId`.

All responses use the app's usual `{ success, data }` envelope.

| Method | Path | Body / query | Returns `data` |
|---|---|---|---|
| GET | `/quran` | – | `{ surahs: Surah[], juz: { juz, surah, ayah }[] }` |
| GET | `/settings` | – | `HifzConfig` |
| PUT | `/settings` | `Partial<HifzConfig>` | `HifzConfig` (ADMIN only) |
| GET | `/halaqas` | `?active=true` | `Halaqa[]` with `teacher {id,name}`, `studentCount` |
| POST | `/halaqas` | `{ name, nameBn?, teacherId?, branchId?, scheduleNote? }` | `Halaqa` |
| PATCH | `/halaqas/:id` | same fields + `active` | `Halaqa` |
| DELETE | `/halaqas/:id` | – | 409 if it has entries (archive with `active:false` instead) |
| GET | `/halaqas/:id/students` | – | `Enrollment[]` with `student {id, name, rollNo, photo, className, sectionName}`, `memorizedParas`, `percent` |
| POST | `/halaqas/:id/students` | `{ studentIds: string[], startDate, direction? }` | `Enrollment[]` (409 for a student already ACTIVE elsewhere, listing them) |
| PATCH | `/enrollments/:id` | `{ status?, halaqaId?, direction?, note? }` | `Enrollment` (move between halaqas, pause, complete) |
| DELETE | `/enrollments/:id` | – | 409 if entries exist (set status LEFT instead) |
| GET | `/daily` | `?halaqaId&date=YYYY-MM-DD` | `{ date, halaqa, rows: [{ enrollmentId, student, entries: { SABAQ?: Entry, SABQI?: Entry, MANZIL?: Entry }, lastSabaq?: Entry }] }` (`lastSabaq` = most recent earlier SABAQ, so the UI can prefill "from") |
| PUT | `/daily` | `{ halaqaId, date, entries: EntryInput[] }` | `{ saved: number, entries: Entry[] }`. Upsert on `(studentId, date, type)`. Validates ranges against Qur'an data and that every student is enrolled in that halaqa. Side effect: none on para progress (teachers mark paras explicitly). |
| DELETE | `/entries/:id` | – | 204 |
| GET | `/students/:studentId/progress` | – | `Progress` (below) |
| PUT | `/students/:studentId/paras/:para` | `{ status, testScore?, note? }` | `ParaProgress`. Setting MEMORIZED/TESTED sends the guardian an in-app notification when `notifyGuardianOnPara` (use the notifications engine). |
| GET | `/reports/monthly` | `?halaqaId&month=YYYY-MM` | `{ month, rows: [{ student, daysPresent, daysAbsent, sabaqDays, newAyahs, parasCompleted, avgMistakes, grades: Record<gradeKey, number> }] }` |
| GET | `/reports/monthly.csv` | same | CSV download (export right) |
| GET | `/me` | `?studentId=` for guardians | `Progress` |

```ts
type EntryInput = { studentId: string; type: 'SABAQ'|'SABQI'|'MANZIL'; status: 'DONE'|'NOT_READY'|'ABSENT';
  fromSurah?: number; fromAyah?: number; toSurah?: number; toAyah?: number; para?: number;
  pages?: number; lines?: number; mistakes?: number; hesitations?: number; grade?: string; note?: string };
type Entry = EntryInput & { id: string; date: string; halaqaId: string | null; recordedBy: { id: string; name: string } };
type Progress = {
  student: { id: string; name: string; rollNo?: string; photo?: string };
  enrollment: (Enrollment & { halaqa: { id: string; name: string; teacher?: { id: string; name: string } } }) | null;
  paras: { para: number; status: 'NOT_STARTED'|'IN_PROGRESS'|'MEMORIZED'|'TESTED'; completedAt?: string; testScore?: number }[]; // always 30 items
  memorizedParas: number; percent: number;            // percent of 6,236 ayahs covered by MEMORIZED/TESTED paras
  currentPosition: { surah: number; ayah: number; para: number } | null; // end of latest SABAQ
  ayahsLast30Days: number; estimatedCompletion: string | null;           // naive pace projection
  heatmap: { date: string; status: 'DONE'|'NOT_READY'|'ABSENT'; grade?: string }[]; // last 120 days, SABAQ only
  recent: Entry[];                                                         // last 20
};
```

### Screens (frontend)
- **Sidebar:** "Hifz / হিফজ" next to Character and Donations, `module: 'islamic.hifz'`, permission `hifz`.
- **`/hifz`** (staff), tabs:
  1. **Daily** (default): pick halaqa + date (Gregorian with Hijri date beside it via `Intl.DateTimeFormat(..., { calendar: 'islamic-umalqura' })`). One row per student; for each enabled type (Sabaq, Sabqi, Manzil): status chip (Done / Not ready / Absent), from→to (surah picker + ayah; "from" prefilled from `lastSabaq`), mistakes, hesitations, grade, note. "Mark all present", "Save" sends only changed rows. On phones each student becomes a card. Keyboard: Enter moves to next field.
  2. **Students**: halaqa roster with % and memorized paras; open a student → progress drawer: 30-para grid (colours by status, tap to set status / record para test), heatmap, current position, pace and estimated completion, recent entries.
  3. **Halaqas**: create/edit/archive, assign teacher, add/move students (student picker with class/section filter).
  4. **Reports**: monthly table per halaqa, CSV export, print-friendly view.
  5. **Settings** (ADMIN): types used, default direction, grade labels, guardian notifications.
- **Student profile** (`/students/:id`): a "Hifz" tab (like `StudentCharacterTab`), hidden when the module is off.
- **`/hifz/mine`** (student and guardian; guardians with a child switcher): progress grid, heatmap, recent lessons and teacher notes.
- All text in English and Bangla (`frontend/src/i18n/bn.hifz.ts` spread into `bn.ts`). Brand rule: orange `#f57722` never under white text; buttons `#c2550a`.

### Tests
- `backend/tests/t15-hifz-logic.test.ts`: Qur'an data integrity (114 surahs, 6,236 ayahs, 30 contiguous juz), range math, juz lookup, percent, pace.
- `backend/tests/t15-hifz.test.ts`: module gate 403 when off, rights, tenant isolation, teacher scoping, one-active-enrollment rule, daily upsert idempotence and range validation, para progress + guardian notification row, guardian `/me` only for own child, monthly report numbers, CSV.
- `frontend/src/pages/hifz/__tests__/hifz-logic.test.ts` and `frontend/src/lib/__tests__/` (madrasa-mode state: all / some / none, entitlement filtering).

### Later (not v1)
AI monthly comment via AI drafts; Hifz section on report cards; completion (খতম) certificate; daily guardian SMS digest; trash/restore integration.
