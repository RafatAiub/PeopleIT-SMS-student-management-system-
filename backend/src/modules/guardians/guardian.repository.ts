import { withTools, type ListTools } from '../data-tools/dataTools.where';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { CreateGuardianDtoType, UpdateGuardianDtoType, GuardianQueryDtoType, LinkGuardianDtoType } from './guardian.dto';

// =============================================================================
// Guardian Repository — All queries scoped by institutionId
// =============================================================================

const guardianSelect = {
  id: true,
  firstName: true,
  lastName: true,
  relationship: true,
  phone: true,
  email: true,
  occupation: true,
  nidNumber: true,
  dateOfBirth: true,
  gender: true,
  avatarUrl: true,
  createdAt: true,
  // T17 custom properties (stripped per viewer by the controller)
  customFields: true,
} as const;

/** B028: optional narrowing — only guardians with a child in these sections. */
export interface GuardianScope {
  sectionIds?: string[];
}

export async function findAll(institutionId: string, query: GuardianQueryDtoType, scope: GuardianScope = {}, tools: ListTools = {}) {
  const { page, pageSize, search } = query;
  const skip = (page - 1) * pageSize;

  const where = {
    institutionId,
    ...(scope.sectionIds ? { students: { some: { student: { sectionId: { in: scope.sectionIds } } } } } : {}),
    ...(search
      ? {
          OR: [
            { firstName: { contains: search, mode: 'insensitive' as const } },
            { lastName: { contains: search, mode: 'insensitive' as const } },
            { phone: { contains: search, mode: 'insensitive' as const } },
            { email: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  };

  // Track G: field/property filters ANDed with the list's own filters.
  const scoped = withTools(where, tools);
  const [guardians, total] = await prisma.$transaction([
    prisma.guardian.findMany({
      where: scoped,
      select: guardianSelect,
      skip,
      take: pageSize,
      orderBy: tools.toolsOrderBy ? [tools.toolsOrderBy, { id: 'asc' }] : { createdAt: 'desc' },
    }),
    prisma.guardian.count({ where: scoped }),
  ]);

  return { guardians, total };
}

export async function findById(institutionId: string, id: string, scope: GuardianScope = {}) {
  return prisma.guardian.findFirst({
    where: {
      id,
      institutionId,
      ...(scope.sectionIds ? { students: { some: { student: { sectionId: { in: scope.sectionIds } } } } } : {}),
    },
    select: {
      ...guardianSelect,
      students: {
        select: {
          isPrimary: true,
          relationship: true,
          student: {
            select: {
              id: true,
              studentId: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      },
    },
  });
}

export async function create(institutionId: string, data: Omit<CreateGuardianDtoType, 'customFields'> & { customFields?: Prisma.InputJsonValue }) {
  return prisma.guardian.create({
    data: { ...data, institutionId },
    select: guardianSelect,
  });
}

export async function update(institutionId: string, id: string, data: Omit<UpdateGuardianDtoType, 'customFields'> & { customFields?: Prisma.InputJsonValue }) {
  return prisma.guardian.update({
    where: { id },
    data: { ...data, institutionId },
    select: guardianSelect,
  });
}

export async function remove(institutionId: string, id: string) {
  return prisma.guardian.deleteMany({ where: { id, institutionId } });
}

export async function linkToStudent(
  guardianId: string,
  studentId: string,
  data: LinkGuardianDtoType,
) {
  return prisma.guardianStudent.create({
    data: {
      guardianId,
      studentId,
      relationship: data.relationship,
      isPrimary: data.isPrimary,
    },
  });
}

export async function unlinkFromStudent(guardianId: string, studentId: string) {
  return prisma.guardianStudent.deleteMany({
    where: { guardianId, studentId },
  });
}

// Resolves the studentIds linked to a GUARDIAN's own login (req.user.sub),
// scoped to their institution. Used for self-service ownership checks
// (e.g. fee invoices) — never trust a client-supplied studentId instead.
export async function findLinkedStudentIdsByUserId(institutionId: string, userId: string): Promise<string[]> {
  const guardian = await prisma.guardian.findFirst({
    where: { userId, institutionId },
    select: {
      students: {
        select: { studentId: true },
      },
    },
  });
  return guardian?.students.map((s) => s.studentId) ?? [];
}

// Richer variant for the guardian's own "my children" UI — full student
// summaries, not just ids.
export async function findLinkedStudentSummariesByUserId(institutionId: string, userId: string) {
  const guardian = await prisma.guardian.findFirst({
    where: { userId, institutionId },
    select: {
      students: {
        select: {
          isPrimary: true,
          student: {
            select: {
              id: true,
              studentId: true,
              firstName: true,
              lastName: true,
              avatarUrl: true,
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  return (guardian?.students ?? []).map((s) => ({ ...s.student, isPrimary: s.isPrimary }));
}
