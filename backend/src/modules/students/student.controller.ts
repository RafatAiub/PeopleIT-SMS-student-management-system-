import { Request, Response, NextFunction } from 'express';
import * as studentService from './student.service';
import {
  successResponse,
  paginatedResponse,
} from '../../utils/response';
import { NotFoundError } from '../../utils/AppError';
import { emitStudentCreatedWebhook } from '../webhooks/webhooks.hooks';
import { actorOf, presentRow, presentRows } from '../custom-fields/properties.service';
import { listToolsOf } from '../data-tools/dataTools.list';
import { getAccess } from '../permissions/permissions.access';
import { hasRight } from '../permissions/permissions.catalog';
import { STUDENT_NID_FIELDS } from './student.dto';

type WithBranch = { customFields?: unknown; branch?: { id: string } | null; class?: unknown };
const branchOfRow = (r: WithBranch) => r.branch?.id ?? null;

/**
 * Track D (same rule as B028 for guardians): parents' NID numbers are shown
 * only to ADMIN/SUPER_ADMIN or a staff role whose grid grants guardians edit.
 * Everyone else gets null plus `nidHidden: true`, and any NID they send on a
 * write is ignored so a re-saved form never wipes the stored value.
 */
async function canSeeParentNid(req: Request): Promise<boolean> {
  const role = req.user!.role;
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') return true;
  const access = req.access ?? (await getAccess(req.user!.sub, req.tenantId!, role));
  return access.governed && hasRight(access.rights, 'guardians', 'edit');
}

function redactParentNid<T>(row: T, canSee: boolean): T {
  if (canSee || !row || typeof row !== 'object') return row;
  const out = { ...(row as Record<string, unknown>) };
  let hidden = false;
  for (const k of STUDENT_NID_FIELDS) {
    if (k in out) {
      out[k] = null;
      hidden = true;
    }
  }
  if (hidden) out.nidHidden = true;
  return out as T;
}

function stripParentNid(body: Record<string, unknown> | undefined, canSee: boolean) {
  if (canSee || !body) return;
  for (const k of STUDENT_NID_FIELDS) delete body[k];
}

// =============================================================================
// Student Controller — thin layer, delegates to student.service.ts
// =============================================================================

export async function listStudents(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { students, total } = await studentService.listStudents(
      req.tenantId!,
      req.query as never,
      req.user?.role,
      await listToolsOf(req, 'STUDENT'),
    );
    // T17: custom properties the viewer may see (list columns / CSV export).
    const visible = await presentRows(req.tenantId!, 'STUDENT', await actorOf(req), students as WithBranch[], branchOfRow);
    paginatedResponse(
      res,
      visible,
      total,
      Number(req.query.page) || 1,
      Number(req.query.pageSize) || 20,
    );
  } catch (error) {
    next(error);
  }
}

export async function getStudent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const student = await studentService.getStudent(req.tenantId!, req.params.id, req.user?.role);
    const shown = redactParentNid(student, await canSeeParentNid(req));
    successResponse(res, await presentRow(req.tenantId!, 'STUDENT', await actorOf(req), shown as typeof student & { customFields?: unknown }, branchOfRow(student as WithBranch)));
  } catch (error) {
    next(error);
  }
}

export async function createStudent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = await actorOf(req);
    const canSee = await canSeeParentNid(req);
    stripParentNid(req.body, canSee);
    const student = await studentService.createStudent(req.tenantId!, req.body, actor);
    successResponse(res, await presentRow(req.tenantId!, 'STUDENT', actor, redactParentNid(student, canSee), branchOfRow(student as WithBranch)), 'Student created successfully', 201);
    emitStudentCreatedWebhook(req.tenantId!, student);
  } catch (error) {
    next(error);
  }
}

export async function updateStudent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = await actorOf(req);
    const canSee = await canSeeParentNid(req);
    stripParentNid(req.body, canSee);
    const student = await studentService.updateStudent(
      req.tenantId!,
      req.params.id,
      req.body,
      actor,
    );
    successResponse(res, await presentRow(req.tenantId!, 'STUDENT', actor, redactParentNid(student, canSee), branchOfRow(student as WithBranch)), 'Student updated successfully');
  } catch (error) {
    next(error);
  }
}

export async function deleteStudent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const trash = await studentService.deleteStudent(req.tenantId!, req.params.id, { userId: req.user?.sub, role: req.user?.role });
    successResponse(res, { trash }, 'Student moved to trash');
  } catch (error) {
    next(error);
  }
}

/**
 * B024/B025: a CSV is decoded as UTF-8 text with every cell kept as typed
 * (Bangla names, leading zeros, 2018-04-12 dates). An Excel sheet gives real
 * Date objects for date cells; numbers are turned into text by the row DTO.
 */
export function readImportSheet(buffer: Buffer, fileName = '', mimeType = ''): unknown[] {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const XLSX = require('xlsx');
  const isCsv = /\.csv$/i.test(fileName) || /text\/csv|application\/csv/i.test(mimeType);
  const workbook = isCsv
    ? XLSX.read(buffer.toString('utf8').replace(/^\uFEFF/, ''), { type: 'string', raw: true })
    : XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json(firstSheet, { defval: null, raw: true });
}

export async function bulkImportStudents(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, message: 'No file uploaded (expected field name "file")' });
      return;
    }

    const rows = readImportSheet(req.file.buffer, req.file.originalname, req.file.mimetype);

    const result = await studentService.bulkImportStudents(req.tenantId!, rows, req.user!.sub);
    successResponse(
      res,
      result,
      `Import complete: ${result.successCount} created, ${result.errorCount} failed`,
      result.errorCount > 0 ? 207 : 201,
    );
  } catch (error) {
    next(error);
  }
}

export async function updateRollNumbers(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await studentService.updateRollNumbers(req.tenantId!, req.user!.sub, req.body);
    successResponse(res, result, 'Roll numbers updated successfully');
  } catch (error) {
    next(error);
  }
}

export async function resetStudentPassword(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { password } = (req.body ?? {}) as { password?: string };
    // Redact the plaintext password from req.body before this router's
    // auditLog middleware reads it on res.on('finish') — that middleware
    // logs req.body verbatim as AuditLog.metadata for every mutating
    // request on this router, and the plaintext password must never be
    // persisted anywhere, including audit logs.
    req.body = { passwordReset: true };
    const result = await studentService.resetStudentPassword(req.tenantId!, req.params.id, password, {
      sub: req.user!.sub,
      role: req.user!.role,
    });
    successResponse(res, result, 'Password reset successfully');
  } catch (error) {
    next(error);
  }
}

export async function bulkAssignClass(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await studentService.bulkAssignClass(req.tenantId!, req.user!.sub, req.body);
    successResponse(res, result, 'Students assigned successfully');
  } catch (error) {
    next(error);
  }
}

export async function getStudentDocuments(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const docs = await studentService.getStudentDocuments(req.tenantId!, req.params.id);
    successResponse(res, docs);
  } catch (error) {
    next(error);
  }
}

export async function addStudentDocument(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const doc = await studentService.addStudentDocument(
      req.tenantId!,
      req.params.id,
      req.body,
    );
    successResponse(res, doc, 'Document added successfully', 201);
  } catch (error) {
    next(error);
  }
}

export async function listClasses(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { prisma } = require('../../config/prisma');
    // B044: a GET never writes. An empty school gets an empty list; starter
    // classes are created only from the setup wizard (POST
    // /saas/onboarding/starter-data).
    const classes = await prisma.class.findMany({
      where: { branch: { institutionId: req.tenantId! } }
    });

    successResponse(res, classes);
  } catch (error) {
    next(error);
  }
}

export async function listSections(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { prisma } = require('../../config/prisma');
    const { classId } = req.query;

    if (!classId) {
      res.status(400).json({ success: false, message: 'classId query parameter is required' });
      return;
    }

    // Verify the class belongs to the caller's tenant before reading any
    // sections — classId is client-supplied and must never
    // be trusted across institutions.
    const ownedClass = await prisma.class.findFirst({
      where: { id: classId as string, branch: { institutionId: req.tenantId! } },
      select: { id: true },
    });
    if (!ownedClass) {
      throw new NotFoundError('Class not found');
    }

    // B044: read only — sections are no longer auto-created (A–G) here.
    const sections = await prisma.section.findMany({
      where: { classId: classId as string },
      include: {
        classTeacher: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                email: true
              }
            }
          }
        }
      }
    });

    successResponse(res, sections);
  } catch (error) {
    next(error);
  }
}

export async function approveStudentApplication(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { email } = req.body as { email: string };
    const result = await studentService.approveStudentApplication(req.tenantId!, req.params.id, email);
    successResponse(res, result, 'Application approved. Student login created');
  } catch (error) {
    next(error);
  }
}

// ── Public (unauthenticated) — Online Registration form ────────────────────

export async function listPublicClasses(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { institutionSlug } = req.query as { institutionSlug?: string };
    if (!institutionSlug) {
      res.status(400).json({ success: false, message: 'institutionSlug query parameter is required' });
      return;
    }
    const classes = await studentService.getPublicClassesForInstitution(institutionSlug);
    successResponse(res, classes);
  } catch (error) {
    next(error);
  }
}

export async function applyForAdmission(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await studentService.applyForAdmission(req.body);
    successResponse(res, result, 'Application submitted successfully', 201);
  } catch (error) {
    next(error);
  }
}

export async function updateMe(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const student = await studentService.updateMe(req.tenantId!, req.user!.sub, req.body);
    successResponse(res, await presentRow(req.tenantId!, 'STUDENT', await actorOf(req), redactParentNid(student, false)), 'Profile updated successfully');
  } catch (error) {
    next(error);
  }
}

export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { prisma } = require('../../config/prisma');
    const student = await prisma.student.findUnique({
      where: { userId: req.user!.sub },
      include: {
        class: true,
        section: true,
        branch: true,
        academicYear: true
      }
    });
    if (!student) {
      res.status(404).json({ success: false, message: 'Student profile not found' });
      return;
    }
    // T17: only properties shown to students.
    // Track D: parents' NIDs never go to the student portal.
    successResponse(res, await presentRow(req.tenantId!, 'STUDENT', await actorOf(req), redactParentNid(student, false), student.branchId));
  } catch (error) {
    next(error);
  }
}
