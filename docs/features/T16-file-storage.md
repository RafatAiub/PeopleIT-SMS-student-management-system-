# T16: File uploads and storage (up to 25 MB, Cloudflare R2)

> Status 2026-12-10: built on `feat/files` (see "What was built" at the end). The sections before it are the original spec; where the build differs, the end section wins.

Branch `feat/files`, worktree `../sms-files`. Migration `<timestamp after the latest on Habib>_t16_file_storage`. Permission: uploads follow the permission of the feature the file belongs to; no new top-level module switch (storage is core).

## Why
Today most features store a **pasted link** (Google Drive, YouTube) instead of a real file (`LectureMaterial.fileUrl` says "external link"), a few send base64 inside JSON (capped by `express.json({ limit: '10mb' })`), and only student bulk import uses multer (5 MB, memory). `.env.example` has `STORAGE_PROVIDER=local|s3` but nothing implements it. The owner wants every part of the app to accept real file uploads up to **25 MB**, on the **cheapest/free platform**.

## Platform decision
**Cloudflare R2** through the S3 API: 10 GB-month storage free, 1M writes and 10M reads a month free, **no egress fees**, then about $0.015/GB-month. Because we use the generic S3 API with a configurable endpoint, the same code works with **Backblaze B2** (10 GB free), Supabase Storage (S3 mode) or MinIO. Render's disk is wiped on every deploy, so production must not store files on local disk.

## Env (add to `.env.example`, validated in `config/env.ts`)
```
STORAGE_PROVIDER=local            # local | s3
STORAGE_LOCAL_PATH=./uploads
STORAGE_MAX_FILE_MB=25
# S3-compatible (Cloudflare R2 / Backblaze B2 / MinIO)
S3_ENDPOINT=                      # R2: https://<accountid>.r2.cloudflarestorage.com
S3_REGION=auto                    # R2 uses "auto"
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_PUBLIC_BASE_URL=               # optional: public bucket/custom domain for PUBLIC files (e.g. https://files.example.com)
S3_FORCE_PATH_STYLE=false         # true for MinIO
```
Keep reading the old `AWS_*` names as fallbacks. In production with `STORAGE_PROVIDER=s3`, a missing bucket/keys/endpoint is a boot error (add to `envChecks.ts`). `STORAGE_PROVIDER=local` in production logs a loud warning (files vanish on Render redeploys) but does not block boot.

## Data model (own section at END of schema: `// ── T16 File storage ──`)
`FileObject`: `id`, `institutionId`, `uploadedById?`, `key` (unique storage key), `originalName`, `contentType`, `size Int` (bytes), `purpose String` (see list), `visibility FileVisibility @default(PRIVATE)`, `status FileStatus @default(PENDING)`, `entityType String?`, `entityId String?`, `checksum String?`, `createdAt`, `updatedAt`, `deletedAt?`. Indexes: `[institutionId, purpose]`, `[institutionId, entityType, entityId]`, `[status, createdAt]`.
Enums: `FileVisibility { PRIVATE PUBLIC }` · `FileStatus { PENDING READY DELETED }`.
Back-relations on Institution and User as single lines.

Storage key: `inst/<institutionId>/<purpose>/<yyyy>/<mm>/<cuid>-<slugified-name>.<ext>` (tenant prefix makes cross-tenant access impossible by construction).

## Allowed files
- Max **25 MB** (`STORAGE_MAX_FILE_MB`), checked on the client, on upload-url request, and again on complete (HEAD the object; delete and reject if bigger or missing).
- Allowed types (by MIME *and* extension): images (jpg, jpeg, png, webp, gif, heic), pdf, Word/Excel/PowerPoint (doc/docx/xls/xlsx/ppt/pptx), odt/ods, txt, csv, rtf, zip, mp3/m4a/wav/ogg, mp4/webm/mov.
- **Blocked:** executables and scripts (exe, msi, bat, cmd, sh, ps1, js, mjs, jar, apk, dll, com, scr, vbs), html/htm/svg/xml (stored-XSS risk). Downloads of non-images are served with `Content-Disposition: attachment`.
- Purposes (validated list, extendable in one constant): `general`, `student_document`, `avatar`, `logo`, `lecture`, `assignment`, `submission`, `notice`, `event`, `website_media`, `website_download`, `course_lesson`, `ledger_attachment`, `support`, `message`, `hifz`, `import`. Each purpose maps to default visibility (website_* and logo/event images PUBLIC; everything else PRIVATE) and to the T6 rights key needed to upload (e.g. lecture→`lectures` create, ledger_attachment→ledger role rules, website_*→`website` create, student_document→`students` edit; avatar of self always allowed).

## API: `/api/v1/files` (authenticate, setTenant, requireTenant, rate-limited)
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/upload-url` | `{ fileName, contentType, size, purpose, entityType?, entityId? }` | `{ fileId, method: 'PUT', uploadUrl, headers, expiresAt }`. For `s3`: presigned PUT (10 min) straight to R2, so the 25 MB never passes through our server. For `local`: `uploadUrl` = `/api/v1/files/<id>/content` (our own endpoint). Creates `FileObject` PENDING. |
| PUT | `/:id/content` | raw body / multipart `file` (local provider only) | 204. multer **disk** storage, 25 MB limit, writes to `STORAGE_LOCAL_PATH`. 404 when provider is s3. |
| POST | `/:id/complete` | – | `FileDto` with status READY (verifies the object exists and its size/type). |
| GET | `/:id` | – | `FileDto` |
| GET | `/:id/open` | `?download=1` | 302 to a short-lived presigned GET (5 min) for PRIVATE files after a permission check; PUBLIC files redirect to `S3_PUBLIC_BASE_URL/<key>` when set. Local provider streams the file with correct headers. **This is the URL stored in existing `fileUrl`/`attachmentUrl` columns**, so no existing column changes. |
| GET | `/` | `?purpose&entityType&entityId&page` | paginated `FileDto[]` (staff only; scoped by tenant and rights) |
| DELETE | `/:id` | – | 204; soft delete (status DELETED, `deletedAt`), object removed by a daily cleanup job after 30 days (fits the existing 30-day trash idea). |
| GET | `/usage` | – | `{ usedBytes, fileCount, limitBytes \| null }` for the school |

`FileDto = { id, originalName, contentType, size, purpose, visibility, status, url /* /api/v1/files/:id/open */, createdAt, uploadedBy?: {id,name} }`.

**Who can open a PRIVATE file:** staff of the same tenant with the rights of its purpose; the uploader; for `student_document`/`submission`/`hifz` also the student and linked guardians of `entityId` when `entityType = 'student'`. Everyone else 404 (not 403, to avoid leaking existence).

**Public website files:** the public site renderer must be able to show PUBLIC files without login: `/:id/open` allows PUBLIC files without auth (or uses `S3_PUBLIC_BASE_URL`).

**Jobs (BullMQ, behind the existing advisory lock):** daily: delete PENDING rows older than 24 h (and their objects), purge DELETED older than 30 days.

**Storage quota:** add plan limit key `storage_mb` to the entitlements catalogue (no plan ⇒ unlimited, same as other limits). Upload-url refuses with 422 "Storage limit reached" when `usedBytes + size > limit`. Record usage in the existing usage module (`COST_PER_STORAGE_MB_BDT` already exists in env) if it fits cleanly; otherwise list it as a follow-up.

**R2 CORS** (owner sets once in the Cloudflare dashboard; put the JSON in the doc): allow `PUT, GET, HEAD` from the app origins (`http://localhost:5173`, the Vercel URL, production domain), header `Content-Type`, max-age 3600.

## Frontend
- `frontend/src/components/common/FileUpload.tsx`: drag-and-drop + click + mobile camera/gallery (`accept`), shows name/size/type, **progress bar** (XHR upload so progress works with presigned PUT), cancel, retry, error messages in EN/BN ("File is larger than 25 MB", "This file type isn't allowed"), image thumbnail preview, `multiple` option, `value`/`onChange` returning `FileDto[]`. Accessible (keyboard, focus ring, 44px targets). Brand rule: orange `#f57722` never under white text; buttons `#c2550a`.
- `frontend/src/hooks/useFileUpload.ts`: upload-url → PUT (with progress) → complete; returns `{ upload, progress, status, error, cancel }`.
- `frontend/src/lib/files.logic.ts`: size/type validation mirroring the backend lists, human file sizes (Bangla digits when in Bangla), icon per type. Self-running test.
- **Wire it in where users currently paste links or upload base64**, keeping the paste-a-link option as a secondary "or paste a link" toggle where links make sense (YouTube):
  - Lecture materials (`LectureMaterial.fileUrl`), assignments (`Assignment.fileUrl`) and student submissions if they exist
  - Student documents (`StudentDocument.fileUrl`), student/guardian/user avatars, institution logo
  - Ledger entry attachment (`LedgerEntry.attachmentUrl`)
  - Event image, notice attachment if the model allows it (no schema change to other models; skip and list if a model has no field)
  - Website builder media library (`SiteMedia.url`), downloads (`SiteDownload.fileUrl`), album photos, committee photos, course lessons
  - Support tickets attachments if the model allows it
- Settings → Plan/usage: show storage used ("1.2 GB of 10 GB") when a limit exists.
- All text EN + BN (`frontend/src/i18n/bn.files.ts` spread into `bn.ts`).

## Tests
- `backend/tests/t16-files-logic.test.ts`: type/extension allow/deny, size limit, key building, purpose→visibility/rights mapping, env checks.
- `backend/tests/t16-files.test.ts`: local provider end-to-end (upload-url → PUT content → complete → open), size > 25 MB rejected, blocked types rejected, tenant isolation (other school gets 404), guardian can open own child's document but not another child's, PUBLIC file opens without auth, PRIVATE needs auth, soft delete, quota refusal, cleanup job. The s3 provider is tested with a mocked S3 client (no network).
- Frontend: `files-logic` self-running test.

## Owner setup (put in the feature doc as a checklist)
1. Cloudflare account → R2 → create bucket `peoplenit-files` (Cloudflare asks for a payment card even on the free tier; Backblaze B2 is the no-card alternative).
2. R2 → Manage API tokens → create token with Object Read & Write on that bucket → copy Access Key ID, Secret, and the account endpoint.
3. Bucket → Settings → CORS → paste the JSON above.
4. Optional: connect a custom domain or enable the public r2.dev URL for website images → `S3_PUBLIC_BASE_URL`.
5. Set the env vars on Render (test) and production; `STORAGE_PROVIDER=s3`.

---

## What was built (2026-12-10)

Migration: `20261210100000_t16_file_storage` (additive: enums `FileVisibility`, `FileStatus`, table `FileObject`, back-relations on Institution and User). On top of the spec `FileObject` has `title`, `description`, `category` and `deletedById`.

### Architecture
```
browser ──POST /files/upload-url──▶ files.service ──▶ getStorage() ──▶ LocalProvider | S3CompatibleProvider
   │  (local) PUT /files/:id/content ─────────────────▲                       (disk)     (R2 / S3 / B2 / MinIO)
   │  (s3)    PUT presigned URL straight to the bucket (size-locked, 10 min)
   └──POST /files/:id/complete → HEAD + first-64-bytes sniff → READY
```
- `backend/src/modules/files/storage/storage.types.ts`: the `StorageProvider` interface: `put`, `getStream` (optional byte range), `head`, `delete`, `getSignedDownloadUrl`, `getSignedUploadUrl`, `publicUrl`. Keys must start with `inst/` and can't contain `..`, backslashes or `//`.
- `storage/index.ts` is the only place that picks a provider (`getStorage()`). Business code never imports a provider. Tests swap it with `setStorageForTests()`.
- `LocalProvider` (default): writes under `STORAGE_LOCAL_PATH` (a temp `.part` file and then a rename; a `.meta.json` sidecar keeps the content type). Uploads stream through `PUT /files/:id/content` with a byte counter that stops at the limit. Downloads go through 5-minute HMAC-signed `/files/:id/raw` links.
- `S3CompatibleProvider`: presigned PUT that signs `content-type` and `content-length` (the bucket refuses any other size) and presigned GET (5 min) with `response-content-disposition`. `S3_PUBLIC_BASE_URL` (optional) serves PUBLIC files without a signature.
- Security: tenant-prefixed keys plus every query is scoped by `institutionId`, and another school's file returns 404. Type is checked by extension and declared MIME. The stored and served type is always the canonical type for the extension, so a file is never served as HTML. Executables, scripts, html/htm/svg/xml are blocked, and a magic-byte sniff on complete catches renamed HTML or EXE files. Served files carry `nosniff` and a sandbox CSP (PDFs instead get `frame-ancestors` limited to the app origins so they can be previewed). Images, PDF, audio and video open inline; everything else downloads.
- Jobs: `files.scheduler.ts` uses an in-process daily timer like the trash purge, not BullMQ. Idempotent. It removes PENDING uploads older than 24 h and DELETED files older than 30 days (row and object).
- Quota: `storage_mb` (already in the limit catalogue) now has a usage count: READY + PENDING bytes, in MB. `upload-url` and restore answer 422 "Storage limit reached". With no plan, storage is unlimited. Recording storage in the usage-cost report (`COST_PER_STORAGE_MB_BDT`) is a follow-up.
- Rate limits: 60 `upload-url` calls a minute per user; anonymous `/open` and `/raw` get their own bucket of 1000 a minute per IP so public website pages are not throttled.

### Endpoints (`/api/v1/files`)
| Method | Path | Notes |
|---|---|---|
| POST | `/upload-url` | `{ fileName, contentType, size, purpose, entityType?, entityId?, category?, title?, description? }` → `{ fileId, method, uploadUrl, headers, expiresAt, maxBytes }`. 413 too big, 415 type, 403 no right, 422 quota |
| PUT | `/:id/content` | local provider only (404 on s3); uploader only |
| POST | `/:id/complete` | → `FileDto` (READY) |
| GET | `/:id/open` | anonymous for PUBLIC. With `Accept: application/json` → `{ url, expiresAt }` (signed). Otherwise 302 (s3) or a stream (local). `?download=1` forces attachment |
| GET | `/:id/raw` | `?exp&d&sig`, local signed link, no login |
| GET | `/` | `?entityType&entityId&purpose&category&search&deleted=1&page&pageSize`. Students and guardians may only list one record |
| GET | `/:id` | metadata |
| PATCH | `/:id` | `{ title?, description?, category? }` (rename / recategorise) |
| DELETE | `/:id` | soft delete (204) |
| POST | `/:id/restore` | within 30 days |
| GET | `/usage` | `{ usedBytes, fileCount, limitBytes, maxFileBytes, provider, byPurpose[] }` |

`FileDto` adds `title, description, category, entityType, entityId, deletedAt, updatedAt, canManage` to the spec's fields.

DTOs for `LectureMaterial.fileUrl`, `Assignment.fileUrl`, `StudentDocument.fileUrl`, ledger `attachmentUrl` and event `imageUrl` now accept `/api/v1/files/<id>/open` (relative or absolute) as well as links (`utils/url.ts` `fileOrHttpUrl` / `isOwnFileUrl`). Website (PUBLIC) files are stored as absolute URLs because the site DTOs require http(s).

### Permissions
| Purpose | Visibility | Who uploads | Who opens (same school) |
|---|---|---|---|
| student_document | private | ADMIN; staff with `students` edit (TEACHER by default) | ADMIN, uploader, staff with `students` view, the student, linked guardians |
| staff_document | private | ADMIN; staff with `staff` edit | ADMIN, uploader, staff with `staff` view, the staff member themselves |
| category `medical` (either) | private | record editors | ADMIN, uploader, record editors (`students`/`staff` edit), the student's guardians (not the student), the staff member |
| submission | private | STUDENT, GUARDIAN (own child only), TEACHER | TEACHER, MANAGEMENT, uploader, the student and guardians |
| hifz | private | `hifz` create | `hifz` view, the student and guardians |
| ledger_attachment | private | ACCOUNTANT | ACCOUNTANT, ADMIN, uploader |
| support, import | private | staff / ADMIN | ADMIN, uploader |
| lecture, assignment, notice, general, message, avatar, course_lesson | private | per feature (`notices` create, `website` create for courses...) | any signed-in member of the school |
| logo, event, website_media, website_download | public | ADMIN / `events` create / `website` create | anyone, no login |

ADMIN and SUPER_ADMIN pass every check. Staff roles are narrowed or widened by the T6 grid. Rename, recategorise, delete and restore of a record's documents need edit rights on that record. Everyone else gets 404, not 403, for files they can't open.

### Categories
- Student: `birth_certificate, photo, admission_form, parent_nid, academic_certificate, transfer_certificate, medical, other`
- Staff/teacher: `cv, nid, photo, appointment_letter, agreement, academic_certificate, training_certificate, experience_certificate, medical, other`

### Frontend
- `components/common/DocumentsPanel.tsx` is a reusable panel (`entityType, entityId, purpose, categories, canUpload, canManage`) with a category picker for new uploads, drag-and-drop multi-upload, a list grouped by category, preview (image or PDF in a modal), download, rename/recategorise/description, delete, and a Deleted view with restore.
- Used on: Student profile → Documents tab (older link-only `StudentDocument` rows still show, read-only, under "Earlier links"), Manage Teacher → row action Documents, Staff list → row action Documents (both store `entityType=staff`, `entityId=User.id`).
- Website media library: the existing `MediaPickerModal` / `MediaField` (pages/website/media) is the reusable picker. Its upload now goes through T16 as `website_media` (PUBLIC) and creates the `SiteMedia` row, so albums, downloads, committee photos, blog and courses all use the same storage.

### Image compression
Images are compressed in the browser **before** `/files/upload-url`, so the size the server checks and R2 stores is the compressed size (`lib/imageCompress.ts`; pure rules in `lib/files.logic.ts`).
- JPEG, PNG, WebP. HEIC only when the browser can decode it with `createImageBitmap`; otherwise the original is uploaded.
- Long side at most **2000 px** for documents and photos (student_document, website_media, notice, event, general, support, message, hifz, course_lesson, ledger_attachment, assignment, submission, lecture). At most **600 px** for avatar and logo. Images are never upscaled, and EXIF orientation is respected (`imageOrientation: 'from-image'`).
- Re-encoded to WebP at quality 0.85 when the browser can encode WebP, otherwise JPEG 0.85 (transparent areas become white). A logo PNG with transparency stays PNG.
- If the result is not smaller, the original is uploaded. GIF, PDF, Office, audio, video, zip and the `import` / `website_download` purposes are never touched.
- The name is kept and the extension fixed when the type changes (`photo.jpg` → `photo.webp`); the new content type is sent.
- Runs in a Web Worker with `OffscreenCanvas` when available, otherwise on a normal canvas, with one file at a time. Any failure uploads the original. A photo over 25 MB is accepted at drop time when it can be compressed; the size is re-checked afterwards.
- The upload row shows the saving ("Compressed: 4.8 MB → 420 KB", Bangla digits in Bangla). The progress bar uses the compressed size. The backend checks (25 MB, type, sniff) are unchanged.

### Provider switch and R2 setup (owner)
The owner's bucket is **`peoplenit`** on Cloudflare R2 (working). On Render (test) and production set:
```
STORAGE_PROVIDER=s3
S3_ENDPOINT=https://<accountid>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=peoplenit
S3_ACCESS_KEY_ID=<R2 token access key id>
S3_SECRET_ACCESS_KEY=<R2 token secret>
S3_PUBLIC_BASE_URL=            # optional: custom domain or r2.dev URL, only for PUBLIC (website) files
```
With `STORAGE_PROVIDER=s3`, a missing bucket, keys or endpoint stops production boot (`envChecks.ts storageEnvIssues`). `STORAGE_PROVIDER=local` in production only logs a warning, because files are lost on a Render redeploy. Leave `STORAGE_PROVIDER=local` for this PC. Files already uploaded to local disk are not moved automatically when switching.

R2 bucket CORS (Cloudflare dashboard → R2 → `peoplenit` → Settings → CORS policy). The owner has set it for these origins; add the production domain when it exists:
```json
[
  {
    "AllowedOrigins": ["http://localhost:5173", "http://localhost:5174", "https://peoplenit-sms.vercel.app"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

### Tests
- `backend/tests/t16-files-logic.test.ts` (19): type/extension allow and deny, MIME mismatch, size, magic bytes, disposition, keys and traversal, own-URL detection, purpose visibility, upload and open rights (medical, staff, guardians), signed links, quota maths, env checks.
- `backend/tests/t16-files.test.ts` (11): local end to end, size and type rejection (including streaming cut-off and a renamed-HTML sniff), feature rights, tenant isolation 404, guardian own child vs another child, medical visibility, PUBLIC without login vs PRIVATE, rename/recategorise/soft delete/restore, usage and quota 422, cleanup job, and the S3 provider with a mocked client (presigned PUT/GET, HEAD on complete, no network).
- `frontend/src/lib/__tests__/files-logic.test.ts` (15, self-running with esbuild): includes compression decisions.

### Open items
- Local provider streams have no HTTP Range support, so long videos can't be seeked when the local provider is used. R2 supports Range.
- `message` attachments open for any member of the school who has the link. Ids are random 25-character values; per-recipient checks would need the messages module.
- Storage cost is not yet recorded in the usage/cost report.
- Support tickets and notices have no attachment UI yet (the `support` and `notice` purposes exist). Course lessons use the website media picker.

