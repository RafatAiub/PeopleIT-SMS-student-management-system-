import crypto from 'crypto';

// =============================================================================
// T16 file storage — pure rules (no Prisma, no Express). Tested by
// tests/t16-files-logic.test.ts. The frontend mirrors the allow/deny lists in
// frontend/src/lib/files.logic.ts.
// =============================================================================

export const MB = 1024 * 1024;
export const DEFAULT_MAX_FILE_MB = 25;
export const UPLOAD_URL_TTL_SEC = 10 * 60;
export const DOWNLOAD_URL_TTL_SEC = 5 * 60;
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// ── Types ────────────────────────────────────────────────────────────────────

/** Extension → MIME types browsers send for it. The FIRST one is what we store and serve. */
export const ALLOWED_TYPES: Record<string, readonly string[]> = {
  jpg: ['image/jpeg', 'image/pjpeg'],
  jpeg: ['image/jpeg', 'image/pjpeg'],
  png: ['image/png'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  heic: ['image/heic', 'image/heif'],
  pdf: ['application/pdf'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ppt: ['application/vnd.ms-powerpoint'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  odt: ['application/vnd.oasis.opendocument.text'],
  ods: ['application/vnd.oasis.opendocument.spreadsheet'],
  txt: ['text/plain'],
  csv: ['text/csv', 'application/vnd.ms-excel', 'text/plain', 'application/csv'],
  rtf: ['application/rtf', 'text/rtf'],
  zip: ['application/zip', 'application/x-zip-compressed', 'application/x-zip'],
  mp3: ['audio/mpeg', 'audio/mp3'],
  m4a: ['audio/mp4', 'audio/x-m4a', 'audio/m4a'],
  wav: ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
  ogg: ['audio/ogg', 'application/ogg', 'video/ogg'],
  mp4: ['video/mp4'],
  webm: ['video/webm', 'audio/webm'],
  mov: ['video/quicktime'],
};

export const ALLOWED_EXTENSIONS = Object.keys(ALLOWED_TYPES);

export const BLOCKED_EXTENSIONS = [
  'exe', 'msi', 'bat', 'cmd', 'sh', 'ps1', 'js', 'mjs', 'jar', 'apk', 'dll', 'com', 'scr', 'vbs', 'html', 'htm', 'svg', 'xml',
] as const;

/** MIME types refused whatever the extension claims (stored-XSS / executables). */
const BLOCKED_MIME = /(text\/html|image\/svg|xml|javascript|ecmascript|x-msdownload|x-msdos-program|x-executable|x-sh\b|x-bat|vnd\.microsoft\.portable-executable|java-archive|vnd\.android\.package-archive)/i;

/** Browsers send these when they don't know the type; we then trust the extension. */
const GENERIC_MIME = new Set(['', 'application/octet-stream', 'binary/octet-stream', 'application/unknown']);

export function fileExtension(name: string): string {
  const base = String(name || '').split(/[\\/]/).pop() || '';
  const i = base.lastIndexOf('.');
  return i <= 0 || i === base.length - 1 ? '' : base.slice(i + 1).toLowerCase();
}

export type FileRejectCode = 'type_not_allowed' | 'too_large' | 'empty' | 'bad_name';

export type FileCheck =
  | { ok: true; ext: string; contentType: string }
  | { ok: false; code: FileRejectCode; message: string; status: 413 | 415 | 400 };

/**
 * Accepts a file when BOTH the extension is allowed and the declared MIME is
 * one of that extension's types (or generic). Returns the canonical MIME we
 * store and serve, so a file can never be served as HTML/SVG.
 */
export function checkFile(input: { fileName: string; contentType?: string | null; size: number }, maxBytes: number): FileCheck {
  const name = String(input.fileName || '').trim();
  if (!name || name.length > 255 || /[\0\r\n]/.test(name)) return { ok: false, code: 'bad_name', message: 'Invalid file name', status: 400 };
  const ext = fileExtension(name);
  const mime = String(input.contentType || '').toLowerCase().split(';')[0].trim();
  if (!ext || (BLOCKED_EXTENSIONS as readonly string[]).includes(ext) || !ALLOWED_TYPES[ext]) {
    return { ok: false, code: 'type_not_allowed', message: "This file type isn't allowed", status: 415 };
  }
  // report.pdf.exe is refused above (last extension wins); x.exe.pdf is stored and served as a PDF.
  if (BLOCKED_MIME.test(mime)) return { ok: false, code: 'type_not_allowed', message: "This file type isn't allowed", status: 415 };
  if (!GENERIC_MIME.has(mime) && !ALLOWED_TYPES[ext].includes(mime)) {
    return { ok: false, code: 'type_not_allowed', message: "This file type isn't allowed", status: 415 };
  }
  if (!Number.isFinite(input.size) || input.size <= 0) return { ok: false, code: 'empty', message: 'This file is empty', status: 400 };
  if (input.size > maxBytes) {
    return { ok: false, code: 'too_large', message: `File is larger than ${Math.round(maxBytes / MB)} MB`, status: 413 };
  }
  return { ok: true, ext, contentType: ALLOWED_TYPES[ext][0] };
}

/**
 * Magic-byte check on the first bytes of an uploaded object: refuses
 * executables and markup whatever the name says.
 */
export function looksDangerous(head: Buffer): boolean {
  if (!head || head.length === 0) return false;
  if (head[0] === 0x4d && head[1] === 0x5a) return true; // MZ (Windows PE)
  if (head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46) return true; // ELF
  if (head[0] === 0xca && head[1] === 0xfe && head[2] === 0xba && head[3] === 0xbe) return true; // Mach-O / class
  let text = head.toString('utf8').replace(/^﻿/, '').trimStart().toLowerCase();
  if (text.startsWith('#!')) return true;
  text = text.slice(0, 64);
  return /^<(!doctype\s+html|html[\s>]|script[\s>]|svg[\s>]|\?xml|iframe[\s>]|body[\s>]|head[\s>])/.test(text);
}

export type FileKind = 'image' | 'pdf' | 'audio' | 'video' | 'other';

export function kindOf(contentType: string): FileKind {
  if (contentType.startsWith('image/')) return 'image';
  if (contentType === 'application/pdf') return 'pdf';
  if (contentType.startsWith('audio/')) return 'audio';
  if (contentType.startsWith('video/')) return 'video';
  return 'other';
}

/** Images, PDFs, audio and video preview inline; everything else downloads. */
export function dispositionFor(contentType: string, forceDownload: boolean): 'inline' | 'attachment' {
  if (forceDownload) return 'attachment';
  return kindOf(contentType) === 'other' ? 'attachment' : 'inline';
}

// ── Keys ─────────────────────────────────────────────────────────────────────

export function slugifyName(name: string): string {
  const ext = fileExtension(name);
  const base = (ext ? name.slice(0, name.length - ext.length - 1) : name).split(/[\\/]/).pop() || '';
  const slug = base
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'file';
}

/** inst/<institutionId>/<purpose>/<yyyy>/<mm>/<id>-<slug>.<ext> */
export function buildKey(institutionId: string, purpose: string, id: string, fileName: string, at: Date = new Date()): string {
  if (!/^[A-Za-z0-9_-]+$/.test(institutionId) || !/^[a-z_]+$/.test(purpose) || !/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error('Invalid key parts');
  }
  const ext = fileExtension(fileName) || 'bin';
  const yyyy = String(at.getUTCFullYear());
  const mm = String(at.getUTCMonth() + 1).padStart(2, '0');
  return `inst/${institutionId}/${purpose}/${yyyy}/${mm}/${id}-${slugifyName(fileName)}.${ext}`;
}

export function keyBelongsTo(key: string, institutionId: string): boolean {
  return key.startsWith(`inst/${institutionId}/`);
}

// ── Purposes & permissions ───────────────────────────────────────────────────

export const FILE_PURPOSES = [
  'general', 'student_document', 'staff_document', 'avatar', 'logo', 'lecture', 'assignment', 'submission', 'notice', 'event',
  'website_media', 'website_download', 'course_lesson', 'ledger_attachment', 'support', 'message', 'hifz', 'import',
  'fee_receipt', 'class_post',
] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

export function isPurpose(v: unknown): v is FilePurpose {
  return typeof v === 'string' && (FILE_PURPOSES as readonly string[]).includes(v);
}

const ADMINS = ['SUPER_ADMIN', 'ADMIN'] as const;
const STAFF = ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] as const;
const EVERYONE = [...STAFF, 'GUARDIAN', 'STUDENT'] as const;

export interface RightRef {
  feature: string;
  action: string;
}

export interface PurposeRule {
  visibility: 'PRIVATE' | 'PUBLIC';
  /**
   * tenant: any signed-in member of the school may open the file (lecture
   * notes, notices, avatars...). restricted: only the uploader, ADMIN, the
   * staff named in `view`, and (for student entities) the student/guardians.
   */
  audience: 'tenant' | 'restricted';
  /** Non-admin roles allowed to upload. A governed staff role also needs `uploadRight` when set. */
  uploadRoles: readonly string[];
  uploadRight?: RightRef;
  /** Restricted purposes: staff roles that may open, narrowed by `viewRight` when set. */
  viewRoles?: readonly string[];
  viewRight?: RightRef;
  /** Student and guardians of entityId (entityType 'student') may open. */
  studentAndGuardians?: boolean;
  /** The staff member the file is about (entityType 'staff', entityId = User.id) may open. */
  staffSelf?: boolean;
  /** Only these file kinds (default: every allowed type). */
  kinds?: readonly FileKind[];
  /** Per-purpose size cap in MB (the global STORAGE_MAX_FILE_MB still applies when smaller). */
  maxMb?: number;
}

export const PURPOSE_RULES: Record<FilePurpose, PurposeRule> = {
  general: { visibility: 'PRIVATE', audience: 'tenant', uploadRoles: STAFF },
  student_document: {
    visibility: 'PRIVATE', audience: 'restricted',
    uploadRoles: ['TEACHER'], uploadRight: { feature: 'students', action: 'edit' },
    viewRoles: STAFF, viewRight: { feature: 'students', action: 'view' },
    studentAndGuardians: true,
  },
  staff_document: {
    visibility: 'PRIVATE', audience: 'restricted',
    uploadRoles: [], uploadRight: { feature: 'staff', action: 'edit' },
    viewRoles: STAFF, viewRight: { feature: 'staff', action: 'view' },
    staffSelf: true,
  },
  avatar: { visibility: 'PRIVATE', audience: 'tenant', uploadRoles: EVERYONE },
  logo: { visibility: 'PUBLIC', audience: 'tenant', uploadRoles: [] },
  lecture: { visibility: 'PRIVATE', audience: 'tenant', uploadRoles: ['TEACHER', 'MANAGEMENT'] },
  assignment: { visibility: 'PRIVATE', audience: 'tenant', uploadRoles: ['TEACHER', 'MANAGEMENT'] },
  submission: {
    visibility: 'PRIVATE', audience: 'restricted',
    uploadRoles: ['STUDENT', 'GUARDIAN', 'TEACHER'],
    viewRoles: ['TEACHER', 'MANAGEMENT'],
    studentAndGuardians: true,
  },
  notice: { visibility: 'PRIVATE', audience: 'tenant', uploadRoles: STAFF, uploadRight: { feature: 'notices', action: 'create' } },
  event: { visibility: 'PUBLIC', audience: 'tenant', uploadRoles: STAFF, uploadRight: { feature: 'events', action: 'create' } },
  website_media: { visibility: 'PUBLIC', audience: 'tenant', uploadRoles: STAFF, uploadRight: { feature: 'website', action: 'create' } },
  website_download: { visibility: 'PUBLIC', audience: 'tenant', uploadRoles: STAFF, uploadRight: { feature: 'website', action: 'create' } },
  course_lesson: { visibility: 'PRIVATE', audience: 'tenant', uploadRoles: STAFF, uploadRight: { feature: 'website', action: 'create' } },
  ledger_attachment: { visibility: 'PRIVATE', audience: 'restricted', uploadRoles: ['ACCOUNTANT'], viewRoles: ['ACCOUNTANT'] },
  support: { visibility: 'PRIVATE', audience: 'restricted', uploadRoles: STAFF, viewRoles: [] },
  message: { visibility: 'PRIVATE', audience: 'tenant', uploadRoles: EVERYONE },
  hifz: {
    visibility: 'PRIVATE', audience: 'restricted',
    uploadRoles: STAFF, uploadRight: { feature: 'hifz', action: 'create' },
    viewRoles: STAFF, viewRight: { feature: 'hifz', action: 'view' },
    studentAndGuardians: true,
  },
  import: { visibility: 'PRIVATE', audience: 'restricted', uploadRoles: [], viewRoles: [] },
  // trx-receipt: the parent's bKash/Nagad screenshot. Tied to the student when the TrxID is submitted;
  // opens for the uploader, that student and their guardians, and staff who may approve fees.
  fee_receipt: {
    visibility: 'PRIVATE', audience: 'restricted',
    uploadRoles: ['GUARDIAN', 'STUDENT'],
    viewRoles: ['ACCOUNTANT'], viewRight: { feature: 'fees', action: 'approve' },
    studentAndGuardians: true,
    kinds: ['image', 'pdf'],
    maxMb: 5,
  },
  // class-discussions: a post's attachment. Before it joins a post only the uploader (and admins) can open it;
  // once attached (entityType 'class_post', entityId = post id) files.service asks the class feed who may read it.
  class_post: {
    visibility: 'PRIVATE', audience: 'restricted',
    uploadRoles: ['TEACHER'], uploadRight: { feature: 'classDiscussions', action: 'create' },
    viewRoles: [],
    maxMb: 10,
  },
};

/** Size cap for one purpose: the smaller of its own cap and the global one. */
export function purposeMaxBytes(purpose: string, globalMaxBytes: number): number {
  const rule = isPurpose(purpose) ? PURPOSE_RULES[purpose] : null;
  return rule?.maxMb ? Math.min(globalMaxBytes, Math.round(rule.maxMb * MB)) : globalMaxBytes;
}

/** Is this stored content type allowed for the purpose? */
export function purposeAllowsType(purpose: string, contentType: string): boolean {
  const rule = isPurpose(purpose) ? PURPOSE_RULES[purpose] : null;
  return !rule?.kinds || rule.kinds.includes(kindOf(contentType));
}

export interface Actor {
  userId: string;
  role: string;
  /** T6 grid applies (staff roles). */
  governed: boolean;
  rights: Record<string, readonly string[] | undefined>;
}

export function isAdminRole(role: string): boolean {
  return (ADMINS as readonly string[]).includes(role);
}

function hasRightOf(actor: Actor, r: RightRef): boolean {
  return !!actor.rights[r.feature]?.includes(r.action);
}

/**
 * Role list AND (for governed staff) the grid right. A grid right beyond
 * the role default also opens it (T6 elevation), like requireRole does.
 */
function roleOrRight(actor: Actor, roles: readonly string[], right?: RightRef): boolean {
  if (isAdminRole(actor.role)) return true;
  if (right && actor.governed) return hasRightOf(actor, right);
  return roles.includes(actor.role);
}

export function canUpload(purpose: FilePurpose, actor: Actor): boolean {
  const rule = PURPOSE_RULES[purpose];
  return roleOrRight(actor, rule.uploadRoles, rule.uploadRight);
}

// ── Document categories ──────────────────────────────────────────────────────

export const STUDENT_DOCUMENT_CATEGORIES = [
  'birth_certificate', 'photo', 'admission_form', 'parent_nid', 'academic_certificate', 'transfer_certificate', 'medical', 'other',
] as const;
export const STAFF_DOCUMENT_CATEGORIES = [
  'cv', 'nid', 'photo', 'appointment_letter', 'agreement', 'academic_certificate', 'training_certificate', 'experience_certificate', 'medical', 'other',
] as const;
export const DOCUMENT_CATEGORIES = Array.from(new Set<string>([...STUDENT_DOCUMENT_CATEGORIES, ...STAFF_DOCUMENT_CATEGORIES]));
/** Categories hidden from everyone but editors of the record and (students) the guardians. */
export const RESTRICTED_CATEGORIES = new Set<string>(['medical']);

export function categoriesFor(entityType: string | null | undefined): readonly string[] {
  if (entityType === 'student') return STUDENT_DOCUMENT_CATEGORIES;
  if (entityType === 'staff') return STAFF_DOCUMENT_CATEGORIES;
  return DOCUMENT_CATEGORIES;
}

/** Record types a file can be attached to (checked against the tenant on upload). */
export const ENTITY_TYPES = ['student', 'staff', 'guardian', 'lecture', 'assignment', 'notice', 'event', 'ledger_entry', 'site', 'course', 'ticket', 'message'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

/** Default purpose for documents attached to a record. */
export function documentPurposeFor(entityType: string): FilePurpose | null {
  if (entityType === 'student') return 'student_document';
  if (entityType === 'staff') return 'staff_document';
  return null;
}

// ── Open / manage decisions ──────────────────────────────────────────────────

export interface FileFacts {
  institutionId: string;
  purpose: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  uploadedById: string | null;
  entityType: string | null;
  entityId: string | null;
  category: string | null;
}

export interface Relation {
  /** The actor is the student the file is about. */
  isStudentSelf: boolean;
  /** The actor is a guardian linked to that student. */
  isGuardianOfStudent: boolean;
}

/** Edit rights on the record a document belongs to (medical documents and management). */
export function canEditRecord(file: Pick<FileFacts, 'entityType' | 'purpose'>, actor: Actor): boolean {
  if (isAdminRole(actor.role)) return true;
  const rule = isPurpose(file.purpose) ? PURPOSE_RULES[file.purpose] : null;
  if (file.entityType === 'student') return roleOrRight(actor, ['TEACHER'], { feature: 'students', action: 'edit' });
  if (file.entityType === 'staff') return roleOrRight(actor, [], { feature: 'staff', action: 'edit' });
  return !!rule && canUpload(file.purpose as FilePurpose, actor);
}

/**
 * Can this signed-in member of the SAME school open a PRIVATE file?
 * (Callers check the tenant first; a different school always gets 404.)
 */
export function canOpenPrivate(file: FileFacts, actor: Actor, rel: Relation): boolean {
  if (isAdminRole(actor.role)) return true;
  if (file.uploadedById && file.uploadedById === actor.userId) return true;
  const rule = isPurpose(file.purpose) ? PURPOSE_RULES[file.purpose] : PURPOSE_RULES.general;

  if (file.category && RESTRICTED_CATEGORIES.has(file.category)) {
    if (file.entityType === 'student') return canEditRecord(file, actor) || rel.isGuardianOfStudent;
    if (file.entityType === 'staff') return canEditRecord(file, actor) || (file.entityId === actor.userId);
    return canEditRecord(file, actor);
  }

  if (rule.audience === 'tenant') return true;

  if (rule.studentAndGuardians && file.entityType === 'student' && (rel.isStudentSelf || rel.isGuardianOfStudent)) return true;
  if (rule.staffSelf && file.entityType === 'staff' && file.entityId === actor.userId) return true;
  return !!rule.viewRoles && roleOrRight(actor, rule.viewRoles, rule.viewRight);
}

/** Rename / recategorise / delete / restore. */
export function canManage(file: FileFacts, actor: Actor): boolean {
  if (isAdminRole(actor.role)) return true;
  if (file.entityType === 'student' || file.entityType === 'staff') return canEditRecord(file, actor);
  if (file.uploadedById && file.uploadedById === actor.userId) return true;
  return isPurpose(file.purpose) && canUpload(file.purpose, actor);
}

// ── Local signed download links ──────────────────────────────────────────────

export function signRawToken(secret: string, fileId: string, expiresAtSec: number, disposition: 'inline' | 'attachment'): string {
  return crypto.createHmac('sha256', secret).update(`t16:${fileId}:${expiresAtSec}:${disposition}`).digest('base64url');
}

export function verifyRawToken(
  secret: string,
  fileId: string,
  expiresAtSec: number,
  disposition: 'inline' | 'attachment',
  sig: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!Number.isFinite(expiresAtSec) || expiresAtSec < nowSec || typeof sig !== 'string') return false;
  const want = Buffer.from(signRawToken(secret, fileId, expiresAtSec, disposition));
  const got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

// ── Quota ────────────────────────────────────────────────────────────────────

/** storage_mb limit in bytes (null = unlimited). */
export function limitBytesFromMb(limitMb: number | null): number | null {
  return limitMb === null || limitMb === undefined ? null : Math.max(0, limitMb) * MB;
}

export function wouldExceedQuota(usedBytes: number, addBytes: number, limitBytes: number | null): boolean {
  return limitBytes !== null && usedBytes + addBytes > limitBytes;
}
