# T16: File uploads and storage (up to 25 MB, Cloudflare R2)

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
