import type { Readable } from 'stream';
import crypto from 'crypto';
import { FileStatus, FileVisibility, Prisma, type FileObject } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { canOpenClassPostFile } from '../class-discussions/classDiscussions.access';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { AppError, BadRequestError, NotFoundError, PermissionDeniedError, ValidationError } from '../../utils/AppError';
import { getAccess } from '../permissions/permissions.access';
import { evaluateResourceLimit } from '../saas/entitlements.service';
import { getStorage, StorageTooLargeError } from './storage';
import {
  buildKey,
  canManage,
  canOpenPrivate,
  canUpload,
  categoriesFor,
  checkFile,
  dispositionFor,
  documentPurposeFor,
  DOWNLOAD_URL_TTL_SEC,
  isAdminRole,
  keyBelongsTo,
  limitBytesFromMb,
  looksDangerous,
  MB,
  PENDING_TTL_MS,
  PURPOSE_RULES,
  purposeAllowsType,
  purposeMaxBytes,
  RESTRICTED_CATEGORIES,
  signRawToken,
  verifyRawToken,
  TRASH_RETENTION_MS,
  UPLOAD_URL_TTL_SEC,
  wouldExceedQuota,
  type Actor,
  type FilePurpose,
  type Relation,
} from './files.logic';
import type { ListFilesQuery, UpdateFileBody, UploadUrlBody } from './files.dto';

// =============================================================================
// T16 file storage service. Every query is scoped by institutionId; a file of
// another school is reported as "not found" (404), never "forbidden".
// =============================================================================

export const FILES_BASE = '/api/v1/files';
export const maxFileBytes = () => Math.round(env.STORAGE_MAX_FILE_MB * MB);

/** HMAC key for local /raw links (derived, so no new secret to manage). */
const rawSecret = () => `${env.JWT_ACCESS_SECRET}:t16-files`;

export interface AuthUser {
  sub: string;
  role: string;
}

export async function actorFor(user: AuthUser, institutionId: string): Promise<Actor> {
  const access = await getAccess(user.sub, institutionId, user.role);
  return { userId: user.sub, role: user.role, governed: access.governed, rights: access.rights as Actor['rights'] };
}

const uploaderSelect = { select: { id: true, firstName: true, lastName: true } } as const;
type FileRow = FileObject & { uploadedBy?: { id: string; firstName: string; lastName: string } | null };

export interface FileDto {
  id: string;
  originalName: string;
  title: string | null;
  description: string | null;
  category: string | null;
  contentType: string;
  size: number;
  purpose: string;
  visibility: FileVisibility;
  status: FileStatus;
  entityType: string | null;
  entityId: string | null;
  url: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  uploadedBy: { id: string; name: string } | null;
  canManage?: boolean;
}

export function toDto(f: FileRow, actor?: Actor): FileDto {
  return {
    id: f.id,
    originalName: f.originalName,
    title: f.title,
    description: f.description,
    category: f.category,
    contentType: f.contentType,
    size: f.size,
    purpose: f.purpose,
    visibility: f.visibility,
    status: f.status,
    entityType: f.entityType,
    entityId: f.entityId,
    url: `${FILES_BASE}/${f.id}/open`,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    deletedAt: f.deletedAt,
    uploadedBy: f.uploadedBy ? { id: f.uploadedBy.id, name: `${f.uploadedBy.firstName} ${f.uploadedBy.lastName}`.trim() } : null,
    ...(actor ? { canManage: canManage(f, actor) } : {}),
  };
}

// ── Relations & checks ───────────────────────────────────────────────────────

async function relationTo(file: Pick<FileObject, 'institutionId' | 'entityType' | 'entityId'>, actor: Actor): Promise<Relation> {
  const rel: Relation = { isStudentSelf: false, isGuardianOfStudent: false };
  if (file.entityType !== 'student' || !file.entityId) return rel;
  if (actor.role !== 'STUDENT' && actor.role !== 'GUARDIAN') return rel;
  const student = await prisma.student.findFirst({
    where: { id: file.entityId, institutionId: file.institutionId },
    select: { userId: true, guardians: { select: { guardian: { select: { userId: true } } } } },
  });
  if (!student) return rel;
  rel.isStudentSelf = actor.role === 'STUDENT' && student.userId === actor.userId;
  rel.isGuardianOfStudent = actor.role === 'GUARDIAN' && student.guardians.some((g) => g.guardian?.userId === actor.userId);
  return rel;
}

export async function canActorOpen(file: FileObject, actor: Actor, institutionId: string): Promise<boolean> {
  if (file.institutionId !== institutionId || !keyBelongsTo(file.key, institutionId)) return false;
  if (file.visibility === FileVisibility.PUBLIC) return true;
  if (canOpenPrivate(file, actor, await relationTo(file, actor))) return true;
  // class-discussions: an attachment opens for whoever can read its post.
  if (file.purpose === 'class_post' && file.entityType === 'class_post' && file.entityId) {
    return canOpenClassPostFile(institutionId, { userId: actor.userId, role: actor.role }, file.entityId);
  }
  return false;
}

/** The attached record must exist in this school (students and staff are checked). */
async function assertEntity(institutionId: string, entityType: string | undefined, entityId: string | undefined, actor: Actor): Promise<void> {
  if (!entityType && !entityId) return;
  if (!entityType || !entityId) throw new BadRequestError('entityType and entityId go together');
  if (entityType === 'student') {
    const s = await prisma.student.findFirst({
      where: { id: entityId, institutionId },
      select: { userId: true, guardians: { select: { guardian: { select: { userId: true } } } } },
    });
    if (!s) throw new NotFoundError('Student not found');
    // Students/guardians may only attach files (submissions) to themselves / their own child.
    if (actor.role === 'STUDENT' && s.userId !== actor.userId) throw new NotFoundError('Student not found');
    if (actor.role === 'GUARDIAN' && !s.guardians.some((g) => g.guardian?.userId === actor.userId)) throw new NotFoundError('Student not found');
  } else if (entityType === 'staff') {
    const u = await prisma.user.findFirst({
      where: { id: entityId, institutionId, role: { notIn: ['STUDENT', 'GUARDIAN', 'SUPER_ADMIN'] } },
      select: { id: true },
    });
    if (!u) throw new NotFoundError('Staff member not found');
  }
}

async function findOwn(institutionId: string, id: string, extra: Prisma.FileObjectWhereInput = {}): Promise<FileRow> {
  const f = await prisma.fileObject.findFirst({ where: { id, institutionId, ...extra }, include: { uploadedBy: uploaderSelect } });
  if (!f || !keyBelongsTo(f.key, institutionId)) throw new NotFoundError('File not found');
  return f;
}

// ── Usage & quota ────────────────────────────────────────────────────────────

export async function usedBytes(institutionId: string): Promise<{ usedBytes: number; fileCount: number }> {
  const agg = await prisma.fileObject.aggregate({
    where: { institutionId, status: { in: [FileStatus.READY, FileStatus.PENDING] } },
    _sum: { size: true },
    _count: { _all: true },
  });
  return { usedBytes: agg._sum.size ?? 0, fileCount: agg._count._all };
}

export async function storageLimitBytes(institutionId: string): Promise<number | null> {
  const ev = await evaluateResourceLimit(institutionId, 'storage_mb', 0);
  return limitBytesFromMb(ev.limit);
}

export async function getUsage(institutionId: string) {
  const [u, limitBytes] = await Promise.all([usedBytes(institutionId), storageLimitBytes(institutionId)]);
  const byPurpose = await prisma.fileObject.groupBy({
    by: ['purpose'],
    where: { institutionId, status: FileStatus.READY },
    _sum: { size: true },
    _count: { _all: true },
  });
  return {
    ...u,
    limitBytes,
    maxFileBytes: maxFileBytes(),
    provider: getStorage().name,
    byPurpose: byPurpose.map((b) => ({ purpose: b.purpose, bytes: b._sum.size ?? 0, count: b._count._all })),
  };
}

// ── Upload ───────────────────────────────────────────────────────────────────

export async function createUploadUrl(institutionId: string, actor: Actor, body: UploadUrlBody) {
  const check = checkFile({ fileName: body.fileName, contentType: body.contentType, size: body.size }, purposeMaxBytes(body.purpose, maxFileBytes()));
  if (!check.ok) throw new AppError(check.message, check.status);
  if (!purposeAllowsType(body.purpose, check.contentType)) throw new AppError("This file type isn't allowed", 415);

  const purpose = body.purpose as FilePurpose;
  if (!canUpload(purpose, actor)) throw new PermissionDeniedError('files', purpose);

  const docPurpose = body.entityType ? documentPurposeFor(body.entityType) : null;
  if ((purpose === 'student_document' || purpose === 'staff_document') && body.entityType && docPurpose !== purpose) {
    throw new BadRequestError('This purpose does not match the record type');
  }
  if (body.category) {
    if (!categoriesFor(body.entityType).includes(body.category)) throw new BadRequestError('Unknown document category');
  }
  await assertEntity(institutionId, body.entityType, body.entityId, actor);

  // A restricted category (medical) can only be added by someone who may read it back.
  if (body.category && RESTRICTED_CATEGORIES.has(body.category) && !isAdminRole(actor.role)) {
    const probe = { institutionId, purpose, visibility: 'PRIVATE' as const, uploadedById: null, entityType: body.entityType ?? null, entityId: body.entityId ?? null, category: body.category };
    if (!canOpenPrivate(probe, actor, { isStudentSelf: false, isGuardianOfStudent: false })) throw new PermissionDeniedError('files', 'medical');
  }

  const [used, limitBytes] = await Promise.all([usedBytes(institutionId), storageLimitBytes(institutionId)]);
  if (wouldExceedQuota(used.usedBytes, body.size, limitBytes)) throw new ValidationError('Storage limit reached');

  // 25-char id (cuid-like): unguessable, safe in keys and URLs.
  const id = `f${crypto.randomBytes(12).toString('hex')}`;
  const key = buildKey(institutionId, purpose, id, body.fileName);
  const storage = getStorage();
  const row = await prisma.fileObject.create({
    data: {
      id,
      institutionId,
      uploadedById: actor.userId,
      key,
      originalName: body.fileName.trim().slice(0, 255),
      title: body.title?.trim() || null,
      description: body.description?.trim() || null,
      category: body.category || null,
      contentType: check.contentType,
      size: body.size,
      purpose,
      visibility: PURPOSE_RULES[purpose].visibility,
      status: FileStatus.PENDING,
      entityType: body.entityType || null,
      entityId: body.entityId || null,
    },
  });

  const expiresAt = new Date(Date.now() + UPLOAD_URL_TTL_SEC * 1000);
  const signed = await storage.getSignedUploadUrl(key, { contentType: check.contentType, size: body.size, expiresInSec: UPLOAD_URL_TTL_SEC });
  return {
    fileId: row.id,
    method: 'PUT' as const,
    uploadUrl: signed ? signed.url : `${FILES_BASE}/${row.id}/content`,
    headers: signed ? signed.headers : { 'Content-Type': check.contentType },
    expiresAt,
    maxBytes: purposeMaxBytes(purpose, maxFileBytes()),
  };
}

/** Local provider only: the browser PUTs the bytes to /files/:id/content. */
export async function receiveContent(institutionId: string, actor: Actor, id: string, body: Readable, contentLength?: number) {
  const storage = getStorage();
  if (storage.supportsDirectUpload) throw new NotFoundError('File not found');
  const f = await findOwn(institutionId, id, { status: FileStatus.PENDING });
  if (f.uploadedById !== actor.userId) throw new NotFoundError('File not found');
  const max = purposeMaxBytes(f.purpose, maxFileBytes());
  if (contentLength !== undefined && contentLength > max) throw new AppError(`File is larger than ${Math.round(max / MB)} MB`, 413);
  try {
    await storage.put(f.key, body, { contentType: f.contentType, maxBytes: max });
  } catch (err) {
    if (err instanceof StorageTooLargeError) throw new AppError(err.message, 413);
    throw err;
  }
}

export async function completeUpload(institutionId: string, actor: Actor, id: string): Promise<FileDto> {
  const f = await findOwn(institutionId, id);
  if (f.uploadedById !== actor.userId && !isAdminRole(actor.role)) throw new NotFoundError('File not found');
  if (f.status === FileStatus.READY) return toDto(f, actor);
  if (f.status !== FileStatus.PENDING) throw new NotFoundError('File not found');

  const storage = getStorage();
  const head = await storage.head(f.key);
  if (!head) throw new BadRequestError('The upload did not arrive. Please try again.');
  const max = purposeMaxBytes(f.purpose, maxFileBytes());
  const reject = async (status: number, message: string) => {
    await storage.delete(f.key).catch(() => undefined);
    await prisma.fileObject.delete({ where: { id: f.id } }).catch(() => undefined);
    throw new AppError(message, status);
  };
  if (head.size > max) await reject(413, `File is larger than ${Math.round(max / MB)} MB`);
  if (head.size <= 0) await reject(400, 'This file is empty');

  const sniff = await storage.getStream(f.key, { range: [0, 63] });
  const chunks: Buffer[] = [];
  for await (const c of sniff.stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  if (looksDangerous(Buffer.concat(chunks).subarray(0, 64))) await reject(415, "This file type isn't allowed");

  const updated = await prisma.fileObject.update({
    where: { id: f.id },
    data: { status: FileStatus.READY, size: head.size },
    include: { uploadedBy: uploaderSelect },
  });
  return toDto(updated, actor);
}

/** Server-side upload in one call (imports, generated files, tests). */
export async function putFromServer(
  institutionId: string,
  actor: Actor,
  input: UploadUrlBody,
  body: Buffer,
): Promise<FileDto> {
  const target = await createUploadUrl(institutionId, actor, { ...input, size: body.length });
  const f = await findOwn(institutionId, target.fileId);
  await getStorage().put(f.key, body, { contentType: f.contentType, maxBytes: maxFileBytes() });
  return completeUpload(institutionId, actor, f.id);
}

// ── Read ─────────────────────────────────────────────────────────────────────

export async function getFile(institutionId: string, actor: Actor, id: string): Promise<FileDto> {
  const f = await findOwn(institutionId, id, { status: { not: FileStatus.PENDING } });
  if (f.status === FileStatus.DELETED && !canManage(f, actor)) throw new NotFoundError('File not found');
  if (!(await canActorOpen(f, actor, institutionId))) throw new NotFoundError('File not found');
  return toDto(f, actor);
}

export async function listFiles(institutionId: string, actor: Actor, q: ListFilesQuery) {
  const entityScoped = !!(q.entityType && q.entityId);
  // Purpose-wide lists are for staff; students/guardians list one record's files.
  if (!entityScoped && (actor.role === 'STUDENT' || actor.role === 'GUARDIAN')) throw new PermissionDeniedError('files', 'view');

  const where: Prisma.FileObjectWhereInput = {
    institutionId,
    status: q.deleted ? FileStatus.DELETED : FileStatus.READY,
    ...(q.deleted ? { deletedAt: { gte: new Date(Date.now() - TRASH_RETENTION_MS) } } : {}),
    ...(q.purpose ? { purpose: q.purpose } : {}),
    ...(q.category ? { category: q.category } : {}),
    ...(q.entityType ? { entityType: q.entityType } : {}),
    ...(q.entityId ? { entityId: q.entityId } : {}),
    ...(q.search ? { OR: [{ originalName: { contains: q.search, mode: 'insensitive' } }, { title: { contains: q.search, mode: 'insensitive' } }] } : {}),
  };
  const rows = await prisma.fileObject.findMany({
    where,
    include: { uploadedBy: uploaderSelect },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  const rel = entityScoped ? await relationTo({ institutionId, entityType: q.entityType!, entityId: q.entityId! }, actor) : { isStudentSelf: false, isGuardianOfStudent: false };
  const visible = rows.filter((f) => {
    if (!keyBelongsTo(f.key, institutionId)) return false;
    if (q.deleted && !canManage(f, actor)) return false;
    return f.visibility === FileVisibility.PUBLIC || canOpenPrivate(f, actor, rel);
  });
  const start = (q.page - 1) * q.pageSize;
  return {
    items: visible.slice(start, start + q.pageSize).map((f) => toDto(f, actor)),
    meta: { total: visible.length, page: q.page, pageSize: q.pageSize, totalPages: Math.max(1, Math.ceil(visible.length / q.pageSize)) },
  };
}

// ── Manage ───────────────────────────────────────────────────────────────────

async function findManageable(institutionId: string, actor: Actor, id: string, status: FileStatus): Promise<FileRow> {
  const f = await findOwn(institutionId, id, { status });
  if (!(await canActorOpen(f, actor, institutionId))) throw new NotFoundError('File not found');
  if (!canManage(f, actor)) throw new PermissionDeniedError('files', 'edit');
  return f;
}

export async function updateFile(institutionId: string, actor: Actor, id: string, body: UpdateFileBody): Promise<FileDto> {
  const f = await findManageable(institutionId, actor, id, FileStatus.READY);
  if (body.category !== undefined && body.category !== null && !categoriesFor(f.entityType).includes(body.category)) {
    throw new BadRequestError('Unknown document category');
  }
  if (body.category && RESTRICTED_CATEGORIES.has(body.category)) {
    const probe = { ...f, category: body.category };
    if (!canOpenPrivate(probe, actor, { isStudentSelf: false, isGuardianOfStudent: false })) throw new PermissionDeniedError('files', 'medical');
  }
  const updated = await prisma.fileObject.update({
    where: { id: f.id },
    data: {
      ...(body.title !== undefined ? { title: body.title?.trim() || null } : {}),
      ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
      ...(body.category !== undefined ? { category: body.category || null } : {}),
    },
    include: { uploadedBy: uploaderSelect },
  });
  return toDto(updated, actor);
}

export async function deleteFile(institutionId: string, actor: Actor, id: string): Promise<void> {
  const f = await findManageable(institutionId, actor, id, FileStatus.READY);
  await prisma.fileObject.update({
    where: { id: f.id },
    data: { status: FileStatus.DELETED, deletedAt: new Date(), deletedById: actor.userId },
  });
}

export async function restoreFile(institutionId: string, actor: Actor, id: string): Promise<FileDto> {
  const f = await findManageable(institutionId, actor, id, FileStatus.DELETED);
  if (!f.deletedAt || f.deletedAt.getTime() < Date.now() - TRASH_RETENTION_MS) throw new NotFoundError('File not found');
  const [used, limitBytes] = await Promise.all([usedBytes(institutionId), storageLimitBytes(institutionId)]);
  if (wouldExceedQuota(used.usedBytes, f.size, limitBytes)) throw new ValidationError('Storage limit reached');
  const updated = await prisma.fileObject.update({
    where: { id: f.id },
    data: { status: FileStatus.READY, deletedAt: null, deletedById: null },
    include: { uploadedBy: uploaderSelect },
  });
  return toDto(updated, actor);
}

// ── Open / download ──────────────────────────────────────────────────────────

export type OpenPlan =
  | { kind: 'redirect'; url: string; expiresAt: Date | null }
  | { kind: 'stream'; file: FileObject; disposition: 'inline' | 'attachment' };

/** Loads a READY file for /open. Anonymous callers only ever see PUBLIC files. */
export async function findOpenable(id: string, auth: { user: AuthUser; institutionId: string } | null): Promise<FileObject> {
  const f = await prisma.fileObject.findFirst({ where: { id, status: FileStatus.READY } });
  if (!f) throw new NotFoundError('File not found');
  if (f.visibility === FileVisibility.PUBLIC) return f;
  if (!auth) throw new NotFoundError('File not found');
  const actor = await actorFor(auth.user, auth.institutionId);
  if (!(await canActorOpen(f, actor, auth.institutionId))) throw new NotFoundError('File not found');
  return f;
}

function signedRawUrl(file: FileObject, disposition: 'inline' | 'attachment') {
  const exp = Math.floor(Date.now() / 1000) + DOWNLOAD_URL_TTL_SEC;
  const sig = signRawToken(rawSecret(), file.id, exp, disposition);
  return { url: `${FILES_BASE}/${file.id}/raw?exp=${exp}&d=${disposition === 'attachment' ? 'a' : 'i'}&sig=${sig}`, expiresAt: new Date(exp * 1000) };
}

/**
 * Where should the browser go for this file?
 * - PUBLIC + public base URL → that URL (cacheable, no signature);
 * - S3 → a 5-minute presigned GET;
 * - local → a 5-minute signed /raw link (JSON) or a direct stream.
 */
export async function planOpen(file: FileObject, opts: { download: boolean; wantJson: boolean }): Promise<OpenPlan> {
  const storage = getStorage();
  const disposition = dispositionFor(file.contentType, opts.download);
  if (file.visibility === FileVisibility.PUBLIC && !opts.download) {
    const pub = storage.publicUrl(file.key);
    if (pub) return { kind: 'redirect', url: pub, expiresAt: null };
  }
  const signed = await storage.getSignedDownloadUrl(file.key, {
    expiresInSec: DOWNLOAD_URL_TTL_SEC,
    fileName: file.originalName,
    contentType: file.contentType,
    disposition,
  });
  if (signed) return { kind: 'redirect', url: signed, expiresAt: new Date(Date.now() + DOWNLOAD_URL_TTL_SEC * 1000) };
  if (opts.wantJson) {
    if (file.visibility === FileVisibility.PUBLIC && !opts.download) return { kind: 'redirect', url: `${FILES_BASE}/${file.id}/open`, expiresAt: null };
    const raw = signedRawUrl(file, disposition);
    return { kind: 'redirect', url: raw.url, expiresAt: raw.expiresAt };
  }
  return { kind: 'stream', file, disposition };
}

export async function findByRawToken(id: string, exp: number, d: string, sig: string): Promise<{ file: FileObject; disposition: 'inline' | 'attachment' }> {
  const disposition = d === 'a' ? 'attachment' : 'inline';
  if (!verifyRawToken(rawSecret(), id, exp, disposition, sig)) throw new NotFoundError('File not found');
  const f = await prisma.fileObject.findFirst({ where: { id, status: FileStatus.READY } });
  if (!f) throw new NotFoundError('File not found');
  return { file: f, disposition };
}

// ── Cleanup job ──────────────────────────────────────────────────────────────

/** Daily: drop PENDING uploads older than 24 h and DELETED files older than 30 days (rows + objects). */
export async function runFileCleanup(now: Date = new Date()): Promise<{ pending: number; purged: number }> {
  const storage = getStorage();
  let pending = 0;
  let purged = 0;
  const batches: Array<[Prisma.FileObjectWhereInput, 'pending' | 'purged']> = [
    [{ status: FileStatus.PENDING, createdAt: { lt: new Date(now.getTime() - PENDING_TTL_MS) } }, 'pending'],
    [{ status: FileStatus.DELETED, deletedAt: { lt: new Date(now.getTime() - TRASH_RETENTION_MS) } }, 'purged'],
  ];
  for (const [where, label] of batches) {
    const failed: string[] = [];
    for (;;) {
      const rows = await prisma.fileObject.findMany({
        where: { ...where, ...(failed.length ? { id: { notIn: failed } } : {}) },
        select: { id: true, key: true },
        take: 200,
      });
      if (!rows.length) break;
      for (const r of rows) {
        try {
          await storage.delete(r.key);
        } catch (err) {
          logger.warn('File cleanup: object delete failed (row kept for the next run)', { id: r.id, error: (err as Error).message });
          failed.push(r.id);
          continue;
        }
        await prisma.fileObject.delete({ where: { id: r.id } }).catch(() => undefined);
        if (label === 'pending') pending += 1;
        else purged += 1;
      }
      if (rows.length < 200) break;
    }
  }
  if (pending || purged) logger.info('File cleanup finished', { pending, purged });
  return { pending, purged };
}
