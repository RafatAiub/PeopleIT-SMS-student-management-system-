# Platform completion plan

Owner brief: 2026-12-10 ("Comprehensive Platform Enhancement, Completion & Production Readiness"). This file is the working checklist. Update the status column as work lands. Statuses:

- **Implemented**: code merged on `Habib`.
- **Tested**: automated tests pass and a person used it end to end.
- **Partial**: some tests or some flows only.
- **Blocked**: needs a key, account or owner decision.
- **Not started**.

"Built" in older docs means implemented, not tested.

## 1. Audit findings (2026-12-10)

**What exists.** About 116 features across 40+ modules (see [CODEMAP.md](../CODEMAP.md)). Multi-tenant by `institutionId`, branch scoping (T6), role rights catalogue (T6), module switches (T0), Bangla/English UI (English source strings, Bangla dictionaries keyed by the English text).

**Testing so far.** Browser UAT on a copy of the showcase school (420 students) covered communication, operations, admissions and HR (partly). Academics, fees and AI/website/madrasa were cut off by usage limits. 117 bug reports, 93 unique after merging duplicates: 2 blockers, 37 major, 38 minor, 16 cosmetic. Tracker: [qa/BUG_TRACKER.csv](../qa/BUG_TRACKER.csv).

**Custom fields today.** `CustomFieldDefinition` supports one object (STUDENT), four types (text, number, date, select), values in `Student.customFields` JSON. No groups, permissions, history, filters, import/export.

**Files today.** No storage backend. Most features store a pasted link; a few send base64. T16 (branch `feat/files`, worktree `../sms-files`) has a full spec and about half the frontend (upload component, hooks, 30 screens wired) but no backend module; untouched since 2026-11-30. This plan adopts T16 for document storage.

**Field gaps.** Research (17 objects) lists the Bangladesh-specific "must" fields: Student (Bangla name, birth registration no., father/mother names and NIDs, structured address), Guardian (Bangla name, NID check), Staff (NID, Bangla/parents' names, MPO index/date/status, pay grade, bank details, education history, employment type), Institution (type, board + codes, structured address, fee account), Subject (board code, subject type, mark distribution), Exam results (CQ/MCQ/practical parts, grade point, GPA with/without 4th subject, merit position), Fees (fee head type, gateway/bank refs), Leave (annual entitlement), Payroll (payment method), Hifz (entry level). Source: `D:\PeopleIT\uat\docs\field-research.json`.

**Environment.**
- Test site: backend on Render is current (`dev` branch); the Vercel frontend is an old build.
- Production: far behind; needs the P6 secrets before deploy.
- AI: OpenRouter works (free models write weak Bangla).
- Gemini key in the local `.env` has the wrong length (92 chars, should be 39).
- Email: Brevo blocks this machine's IP (Authorised IPs setting).
- SMS: provider details pending.

## 2. Build tracks and order

Each track runs in its own worktree and branch, merges through `/verify`, and updates this file, CHANGELOG, STATUS and CODEMAP.

| # | Track | Branch | Depends on | Status |
|---|---|---|---|---|
| A | Blockers and security bugs | `fix/p0-security` | none | Implemented and tested (35 API tests), merged 2026-12-11 |
| B | Document and media storage (finish T16) | `feat/files` | none | Implemented and tested (30 API + 15 logic tests), merged 2026-12-11; screens wired but not all clicked through |
| C | Property engine core (definitions, groups, 20 types, values, history, Manage Properties UI, form + record rendering) | `feat/properties` | B for file/image types | Implemented and tested (API + logic tests; browser smoke: Properties page, create property, student profile tabs), merged 2026-12-10 (`035b0f4`). See [T17-properties.md](../features/T17-properties.md) |
| D | Bangladesh default fields (real columns) + forms | `feat/bd-fields` | C (shared forms) | Merged 2026-12-13 (`2b95fd8`) |
| E | Record pages: Student and Teacher (tabs, documents, timeline, associations) | `feat/record-pages` | B, C, D | Merged 2026-12-13 (`390a333`). See [E-record-pages.md](../features/E-record-pages.md) |
| F | Remaining major/minor bugs by module | `fix/uat-bugs` | A | Partial: 25 bugs fixed + 1 partial (B055); 16 API tests pass, 6 need an owner decision, 6 left to Tracks L/H; open minor/cosmetic bugs remain. Branch `fix/uat-bugs` (`925cfc1`, `e199f16`), not merged |
| G | Search, filters, saved views, bulk edit, import/export with custom properties | `feat/data-tools` | C | Merged 2026-12-13 (`06e9b95`); Students, Guardians, Enquiries (Staff/Invoices not wired). See docs/features/TG-data-tools.md |
| H | TrxID rejection notice, AI provider settings per task, usage/cost tracking, Bangla quality checks | `feat/ai-config` | none | Implemented and tested (18 logic + 8 API + 5 reject-notice tests; settings/usage pages not clicked in a browser), merged 2026-12-10 (migration `20261214100000_ai_config_usage`; see docs/features/H-ai-config.md) |
| I | AI agents with approval, in-app assistant | `feat/ai-agents` | H | Not started |
| J | Finish UAT for academics, fees, AI/website/madrasa; automated tenant-isolation tests | n/a | A | Partial |
| L | UI/UX pass with the `ui-ux-pro-max` and `ui-styling` skills (+ product-design agent): record pages, tables, forms, empty/loading/error states, mobile 390px, Bangla typography; also translate the ~1,009 UI strings that have no Bangla yet | `feat/ui-pass` | C, E | Not started (owner asked 2026-12-11; Track C already applies both skills) |
| K | Production readiness: monitoring, backups + restore test, deploy sync | n/a | owner keys | Blocked |

Running copy pass: `copy-polish` (writing rules from no-ai-slop / Not-Ai) in `../sms-copy`; merge before tracks that touch the same screens.

## 3. Track A scope (first)

Blockers and data-exposure bugs:

| Bug | Problem |
|---|---|
| B059, B041, B060 | New accounts and new school admins can't sign in while email is off. Accounts created by an admin, and admins who set a password through the approval link, should count as verified. |
| B042 | /apply with a non-allowlisted email redirects to login with no message. |
| B043 | Approval dialog shows an empty password. |
| B001 | Notice audience and inactive notices leak to guardians and students. |
| B003 | Teachers edit or delete any notice. |
| B002 | Teacher dashboard shows school finances. |
| B004 | Messages API lets anyone message anyone. |
| B028 | Teachers read every guardian's NID and phone. |
| B061 | Teacher role can delete students. |
| B052 | Librarian sees and exports the full student list. |
| B062, B063 | HR and Staff create logins with the wrong role. |
| B044 | A GET request creates 91 sections for a new school. |
| B045 | The admission wizard saves on step 4 and skips review. |
| B029 | Duplicate roll numbers. |
| B064 | Payroll dialog adds numbers as text. |
| B065 | Custom-role menu and page visibility ignore the role rights. |

Each fix gets a backend test (API level, not only UI).

## 4. Property engine design (Track C)

- **Definitions.** Extend `CustomFieldDefinition` (additive columns): `groupId`, `labelBn`, `description`, `placeholder`, `defaultValue Json`, `unique`, `visibility` (all staff / roles), `viewRoles Json`, `editRoles Json`, `branchIds Json`, `showOnCreate`, `showOnEdit`, `showInTable`, `isSystem`, `archivedAt`, `validation Json` (min/max/length/pattern/decimals/currency), `config Json` (options, association target, auto-ID format, formula). Entity list grows from STUDENT to every object in the brief. Existing student definitions keep working unchanged.
- **Groups.** New `PropertyGroup` (institutionId, entity, name, nameBn, sortOrder).
- **Values.** One `customFields Json?` column per object model (Student already has it); Postgres JSONB supports filtering and sorting. Uniqueness enforced in the service.
- **History and timeline.** New `RecordActivity` (institutionId, entityType, entityId, action, field?, oldValue?, newValue?, actorId, createdAt), used by the activity timeline for every object.
- **Types.** text, textarea, number, phone, email, url, date, datetime, select, multiselect (checkboxes), radio, boolean, currency, percent, file, image, user (staff association), record (association to another object), autoId, formula (read-only, safe expression over number properties; no code execution).
- **UI.** Settings → Properties, one tab per object (HubSpot-like list: search, groups, type icons, required/custom/system badges, drag to reorder, edit panel, usage count, archive). A shared `<PropertyFields entity=… />` renders definitions in create/edit forms and record pages; a shared column/filter adapter adds custom properties to tables, exports and imports.
- **Rules.** Tenant and branch scoped; rights checked on the server for view and edit; sensitive types (NID, bank) default to restricted roles.

## 5. Not in scope until the owner provides keys or decides

Online payment gateways, real SMS sending, real email sending (Brevo IP setting), paid AI model, production deploy, WhatsApp, native mobile app.
