import type { ListTools } from '../data-tools/dataTools.where';
import * as guardianRepository from './guardian.repository';
import { prisma } from '../../config/prisma';
import { NotFoundError, ConflictError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import type {
  CreateGuardianDtoType,
  UpdateGuardianDtoType,
  GuardianQueryDtoType,
  LinkGuardianDtoType,
} from './guardian.dto';
import { moveToTrash } from '../trash/trash.service';
import { teacherSectionIds } from '../reports/analytics.scope';
import { Prisma } from '@prisma/client';
import { prepareValues, recordPropertyChanges, type PropertyActor } from '../custom-fields/properties.service';

// =============================================================================
// Guardian Service — Business logic
// =============================================================================

/**
 * B028: who is reading. A TEACHER sees only guardians of students in their
 * own sections (class-teacher + timetable). The NID number is shown only to
 * ADMIN/SUPER_ADMIN or a role whose grid grants guardians edit.
 */
export interface GuardianViewer {
  userId: string;
  role: string;
  canSeeNid: boolean;
}

async function scopeFor(institutionId: string, viewer?: GuardianViewer): Promise<guardianRepository.GuardianScope> {
  if (viewer?.role !== 'TEACHER') return {};
  return { sectionIds: [...(await teacherSectionIds(institutionId, viewer.userId))] };
}

function redact<T extends { nidNumber?: string | null }>(row: T, viewer?: GuardianViewer): T {
  if (!viewer || viewer.canSeeNid) return row;
  return { ...row, nidNumber: null, nidHidden: true };
}

export async function listGuardians(institutionId: string, query: GuardianQueryDtoType, viewer?: GuardianViewer, tools: ListTools = {}) {
  const { guardians, total } = await guardianRepository.findAll(institutionId, query, await scopeFor(institutionId, viewer), tools);
  return { guardians: guardians.map((g) => redact(g, viewer)), total };
}

export async function getGuardian(institutionId: string, id: string, viewer?: GuardianViewer) {
  const guardian = await guardianRepository.findById(institutionId, id, await scopeFor(institutionId, viewer));
  if (!guardian) {
    throw new NotFoundError(`Guardian with ID '${id}' not found`);
  }
  return redact(guardian, viewer);
}

export async function createGuardian(institutionId: string, data: CreateGuardianDtoType, actor?: PropertyActor) {
  const { customFields: submitted, ...rest } = data;
  const { values } = await prepareValues('GUARDIAN', institutionId, submitted ?? undefined, { isCreate: true, actor });
  const guardian = await guardianRepository.create(institutionId, {
    ...rest,
    ...(values !== undefined ? { customFields: values as Prisma.InputJsonValue } : {}),
  });
  logger.info('Guardian created', { guardianId: guardian.id, institutionId });
  return guardian;
}

export async function updateGuardian(
  institutionId: string,
  id: string,
  data: UpdateGuardianDtoType,
  actor?: PropertyActor,
) {
  const existing = await guardianRepository.findById(institutionId, id);
  if (!existing) {
    throw new NotFoundError(`Guardian with ID '${id}' not found`);
  }
  const { customFields: submitted, ...rest } = data;
  const { values, changes } = await prepareValues('GUARDIAN', institutionId, submitted ?? undefined, {
    isCreate: false,
    existing: (existing as { customFields?: unknown }).customFields,
    actor,
    recordId: id,
  });
  const updated = await guardianRepository.update(institutionId, id, {
    ...rest,
    ...(values !== undefined ? { customFields: values as Prisma.InputJsonValue } : {}),
  });
  await recordPropertyChanges(institutionId, 'GUARDIAN', id, changes, actor?.userId);
  return updated;
}

export async function deleteGuardian(institutionId: string, id: string, actor: { userId?: string | null; role?: string } = {}) {
  const existing = await guardianRepository.findById(institutionId, id);
  if (!existing) {
    throw new NotFoundError(`Guardian with ID '${id}' not found`);
  }
  // T5: to the trash (their portal login is paused until restored).
  const entry = await moveToTrash({ institutionId, userId: actor.userId ?? null, role: actor.role }, 'GUARDIAN', id);
  logger.info('Guardian moved to trash', { guardianId: id, institutionId });
  return entry;
}

export async function linkGuardianToStudent(
  institutionId: string,
  studentId: string,
  data: LinkGuardianDtoType,
) {
  // Verify student belongs to institution
  const student = await prisma.student.findFirst({
    where: { id: studentId, institutionId },
    select: { id: true },
  });
  if (!student) {
    throw new NotFoundError(`Student with ID '${studentId}' not found`);
  }

  // Verify guardian belongs to institution
  const guardian = await guardianRepository.findById(institutionId, data.guardianId);
  if (!guardian) {
    throw new NotFoundError(`Guardian with ID '${data.guardianId}' not found`);
  }

  // Check for existing link
  const existingLink = await prisma.guardianStudent.findFirst({
    where: { guardianId: data.guardianId, studentId },
    select: { guardianId: true },
  });
  if (existingLink) {
    throw new ConflictError('Guardian is already linked to this student');
  }

  return guardianRepository.linkToStudent(data.guardianId, studentId, data);
}

export async function getMyLinkedStudentIds(institutionId: string, userId: string) {
  return guardianRepository.findLinkedStudentIdsByUserId(institutionId, userId);
}

export async function getMyLinkedStudentSummaries(institutionId: string, userId: string) {
  const summaries = await guardianRepository.findLinkedStudentSummariesByUserId(institutionId, userId);

  // Usage-event log for pilot measurement (guardian portal adoption). Fires
  // on every dashboard load, since that's the meaningful "used the portal"
  // signal for this feature, not just the first visit.
  await prisma.auditLog
    .create({
      data: {
        institutionId,
        userId,
        action: 'GUARDIAN_PORTAL_VIEW',
        resource: 'Guardian',
        metadata: { linkedChildrenCount: summaries.length },
      },
    })
    .catch(() => {});

  return summaries;
}

export async function unlinkGuardianFromStudent(
  institutionId: string,
  studentId: string,
  guardianId: string,
) {
  // Verify student belongs to institution
  const student = await prisma.student.findFirst({
    where: { id: studentId, institutionId },
    select: { id: true },
  });
  if (!student) {
    throw new NotFoundError(`Student with ID '${studentId}' not found`);
  }

  await guardianRepository.unlinkFromStudent(guardianId, studentId);
  logger.info('Guardian unlinked from student', { guardianId, studentId, institutionId });
}
