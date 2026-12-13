import { Prisma } from '@prisma/client';
import { wordSearch } from '../../utils/nameSearch';
import { prisma } from '../../config/prisma';
import { studentScope } from '../../config/branchScope';
import { withTools, type ListTools } from '../data-tools/dataTools.where';
import type {
  CreateStudentDtoType,
  UpdateStudentDtoType,
  StudentQueryDtoType,
  CreateStudentDocumentDtoType,
} from './student.dto';

// =============================================================================
// Student Repository — All Prisma queries with select projections
// RULE: Every query MUST include institutionId (passed as parameter)
// =============================================================================

// Track D: Bangladesh default fields on the detail view.
export const STUDENT_BD_FIELDS = [
  'nameBn', 'birthRegistrationNo',
  'fatherNameEn', 'fatherNameBn', 'motherNameEn', 'motherNameBn', 'fatherNid', 'motherNid',
  'presentDivision', 'presentDistrict', 'presentUpazila', 'presentUnion', 'presentVillage', 'presentPostOffice', 'presentPostCode',
  'permanentDivision', 'permanentDistrict', 'permanentUpazila', 'permanentUnion', 'permanentVillage', 'permanentPostOffice', 'permanentPostCode',
] as const;
const STUDENT_BD_SELECT = Object.fromEntries(STUDENT_BD_FIELDS.map((k) => [k, true])) as Record<(typeof STUDENT_BD_FIELDS)[number], true>;

// Shared select projection for list views (lean)
const studentListSelect = {
  id: true,
  studentId: true,
  firstName: true,
  lastName: true,
  nameBn: true, // Track D
  gender: true,
  status: true,
  phone: true,
  email: true,
  admissionDate: true,
  rollNumber: true,
  dateOfBirth: true,
  bloodGroup: true,
  religion: true,
  nationality: true,
  department: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
  caste: true,
  address: true,
  avatarUrl: true,
  user: { select: { avatarUrl: true } },
  class: { select: { id: true, name: true } },
  section: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  // T17: custom properties (list columns / CSV export; stripped per viewer by the controller)
  customFields: true,
  guardians: {
    where: { isPrimary: true },
    take: 1,
    select: {
      relationship: true,
      guardian: { select: { id: true, firstName: true, lastName: true, email: true, avatarUrl: true } },
    },
  },
} as const;

// Full projection for single student view — exported so student.service.ts
// can reuse it when creating a student inside a $transaction (bypassing this
// module's own `prisma` client to stay on the transaction's tx client).
export const studentDetailSelect = {
  id: true,
  studentId: true,
  firstName: true,
  lastName: true,
  dateOfBirth: true,
  gender: true,
  phone: true,
  email: true,
  address: true,
  bloodGroup: true,
  religion: true,
  nationality: true,
  department: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
  caste: true,
  height: true,
  weight: true,
  permanentAddress: true,
  hobbies: true,
  avatarUrl: true,
  status: true,
  admissionDate: true,
  rollNumber: true,
  // Wave C profile extras (need migration 20260927000000_wave_c_feature_foundation)
  previousSchool: true,
  previousClass: true,
  medicalNotes: true,
  allergies: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  emergencyContactRelation: true,
  customFields: true,
  applicationStatus: true,
  // Track D: Bangladesh default fields (NIDs redacted per viewer in the service)
  ...STUDENT_BD_SELECT,
  createdAt: true,
  updatedAt: true,
  class: { select: { id: true, name: true, level: true } },
  section: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  academicYear: { select: { id: true, label: true } },
  guardians: {
    select: {
      isPrimary: true,
      relationship: true,
      guardian: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          nameBn: true, // Track D
          phone: true,
          email: true,
          relationship: true,
        },
      },
    },
  },
} as const;

export async function findAll(
  institutionId: string,
  query: StudentQueryDtoType,
  tools: ListTools = {},
) {
  const { page, pageSize, search, classId, sectionId, branchId, academicYearId, status } = query;
  const skip = (page - 1) * pageSize;

  const where = {
    institutionId,
    ...(classId ? { classId } : {}),
    ...(sectionId ? { sectionId } : {}),
    // T6: a student's branch is its class's branch (see config/branchScope.ts).
    ...(academicYearId ? { academicYearId } : {}),
    ...(status ? { status } : {}),
    // B026: each word of the search must match some field, so a full name works.
    AND: [
      ...(branchId ? [studentScope([branchId])] : []),
      wordSearch(search, ['firstName', 'lastName', 'studentId', 'email', 'phone']),
    ],
  };

  // Track G: field/property filters ANDed with the list's own filters.
  const scoped = withTools(where, tools);
  const [students, total] = await prisma.$transaction([
    prisma.student.findMany({
      where: scoped,
      select: studentListSelect,
      skip,
      take: pageSize,
      orderBy: tools.toolsOrderBy ? [tools.toolsOrderBy, { id: 'asc' }] : { createdAt: 'desc' },
    }),
    prisma.student.count({ where: scoped }),
  ]);

  return { students, total };
}

export async function findById(institutionId: string, id: string) {
  return prisma.student.findFirst({
    where: { id, institutionId },
    select: studentDetailSelect,
  });
}

export async function findByStudentId(institutionId: string, studentId: string) {
  return prisma.student.findFirst({
    where: { institutionId, studentId },
    select: { id: true },
  });
}

// Resolves a STUDENT-role login's own studentId for self-service ownership
// checks (e.g. fee invoices) — never trust a client-supplied studentId instead.
export async function findByUserId(institutionId: string, userId: string) {
  return prisma.student.findFirst({
    where: { institutionId, userId },
    select: { id: true },
  });
}

/**
 * Resolves a student's own login User id, for notification delivery.
 * Notifications are addressed to the student's account rather than a linked
 * Guardian record: in practice most guardians share the student's login
 * (Guardian.userId is frequently null - there is no onboarding flow that
 * provisions a separate guardian account), so the student's own account is
 * the reliable, always-present delivery target. `userId` is nullable on
 * Student too (legacy/edge-case data), so callers must still handle null.
 */
export async function findUserIdForStudent(
  institutionId: string,
  studentId: string,
): Promise<string | null> {
  const student = await prisma.student.findFirst({
    where: { id: studentId, institutionId },
    select: { userId: true },
  });
  return student?.userId ?? null;
}

export async function create(
  institutionId: string,
  data: Omit<CreateStudentDtoType, 'customFields'> & { customFields?: Prisma.InputJsonValue },
) {
  return prisma.student.create({
    data: {
      ...data,
      institutionId,
    },
    select: studentDetailSelect,
  });
}

/** customFields arrives already validated/normalised by the service as JSON. */
export type StudentWriteData = Omit<UpdateStudentDtoType, 'customFields'> & {
  customFields?: Prisma.InputJsonValue;
};

export async function update(
  institutionId: string,
  id: string,
  data: StudentWriteData,
) {
  // Scope the write itself to the tenant (defense in depth, not just the
  // service-layer existence check) — matches remove()'s pattern below.
  const result = await prisma.student.updateMany({
    where: { id, institutionId },
    data: {
      ...data,
      // Prevent tenant escape — institutionId cannot be changed
      institutionId,
    },
  });
  if (result.count === 0) {
    return null;
  }
  return prisma.student.findFirst({
    where: { id, institutionId },
    select: studentDetailSelect,
  });
}

export async function remove(institutionId: string, id: string) {
  // Verify ownership before delete
  return prisma.student.deleteMany({
    where: { id, institutionId },
  });
}

// ── Documents ─────────────────────────────────────────────────────────────────

export async function findDocuments(institutionId: string, studentId: string) {
  return prisma.studentDocument.findMany({
    where: { studentId, institutionId },
    select: {
      id: true,
      name: true,
      type: true,
      fileUrl: true,
      fileSize: true,
      mimeType: true,
      uploadedAt: true,
    },
    orderBy: { uploadedAt: 'desc' },
  });
}

export async function createDocument(
  institutionId: string,
  studentId: string,
  data: CreateStudentDocumentDtoType,
) {
  return prisma.studentDocument.create({
    data: {
      ...data,
      institutionId,
      studentId,
    },
    select: {
      id: true,
      name: true,
      type: true,
      fileUrl: true,
      fileSize: true,
      mimeType: true,
      uploadedAt: true,
    },
  });
}
