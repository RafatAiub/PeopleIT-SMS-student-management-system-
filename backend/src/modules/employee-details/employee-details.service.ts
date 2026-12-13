import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { NotFoundError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { EMPLOYEE_BANK_FIELDS, EMPLOYEE_NID_FIELDS, type UpsertEmployeeDetailDtoType } from './employee-details.dto';

// =============================================================================
// Track D — employee (teacher / staff) Bangladesh details. One row per User;
// every query is scoped by institutionId.
// =============================================================================

/** Roles that never have employee details. */
const NON_EMPLOYEE_ROLES = new Set(['STUDENT', 'GUARDIAN', 'SUPER_ADMIN']);

export interface EmployeeViewer {
  canSeeNid: boolean;
  canSeeBank: boolean;
}

const detailSelect = {
  id: true,
  userId: true,
  nameBn: true,
  fatherNameEn: true,
  fatherNameBn: true,
  motherNameEn: true,
  motherNameBn: true,
  nidNumber: true,
  employmentType: true,
  firstJoiningDate: true,
  mpoStatus: true,
  mpoIndexNumber: true,
  mpoEnlistingDate: true,
  payScaleGrade: true,
  bankName: true,
  bankBranchName: true,
  bankRoutingNumber: true,
  bankAccountName: true,
  bankAccountNumber: true,
  educationHistory: true,
  updatedAt: true,
} satisfies Prisma.EmployeeDetailSelect;

type DetailRow = Prisma.EmployeeDetailGetPayload<{ select: typeof detailSelect }>;

/** Hide NID / bank fields the viewer may not see; flags tell the UI why they are empty. */
export function redactEmployeeDetail(row: Record<string, unknown>, viewer: EmployeeViewer) {
  const out: Record<string, unknown> = { ...row };
  if (!viewer.canSeeNid) {
    for (const k of EMPLOYEE_NID_FIELDS) out[k] = null;
    out.nidHidden = true;
  }
  if (!viewer.canSeeBank) {
    for (const k of EMPLOYEE_BANK_FIELDS) out[k] = null;
    out.bankHidden = true;
  }
  return out;
}

async function assertEmployee(institutionId: string, userId: string) {
  const user = await prisma.user.findFirst({ where: { id: userId, institutionId }, select: { id: true, role: true } });
  if (!user || NON_EMPLOYEE_ROLES.has(user.role)) throw new NotFoundError('Teacher or staff member not found');
  return user;
}

function emptyDetail(userId: string): Record<string, unknown> {
  const blank: Record<string, unknown> = { id: null, userId };
  for (const k of Object.keys(detailSelect)) if (!(k in blank)) blank[k] = null;
  return blank;
}

export async function getEmployeeDetail(institutionId: string, userId: string, viewer: EmployeeViewer) {
  await assertEmployee(institutionId, userId);
  const row = await prisma.employeeDetail.findFirst({ where: { institutionId, userId }, select: detailSelect });
  return redactEmployeeDetail((row as Record<string, unknown> | null) ?? emptyDetail(userId), viewer);
}

/** The signed-in employee's own row (they may always see their own NID and bank). */
export async function getMyEmployeeDetail(institutionId: string, userId: string) {
  const row = await prisma.employeeDetail.findFirst({ where: { institutionId, userId }, select: detailSelect });
  return (row as Record<string, unknown> | null) ?? emptyDetail(userId);
}

export async function upsertEmployeeDetail(
  institutionId: string,
  userId: string,
  data: UpsertEmployeeDetailDtoType,
  viewer: EmployeeViewer,
) {
  await assertEmployee(institutionId, userId);
  // A writer who may not see a field may not change it either.
  const patch: Record<string, unknown> = { ...data };
  if (!viewer.canSeeNid) for (const k of EMPLOYEE_NID_FIELDS) delete patch[k];
  if (!viewer.canSeeBank) for (const k of EMPLOYEE_BANK_FIELDS) delete patch[k];
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete patch[k];
  if ('educationHistory' in patch) {
    patch.educationHistory = patch.educationHistory === null ? Prisma.DbNull : (patch.educationHistory as Prisma.InputJsonValue);
  }

  const existing = await prisma.employeeDetail.findFirst({ where: { institutionId, userId }, select: { id: true } });
  let row: DetailRow;
  if (existing) {
    row = await prisma.employeeDetail.update({ where: { id: existing.id }, data: patch, select: detailSelect });
  } else {
    row = await prisma.employeeDetail.create({
      data: { ...(patch as Prisma.EmployeeDetailUncheckedCreateInput), institutionId, userId },
      select: detailSelect,
    });
  }
  logger.info('Employee details saved', { institutionId, userId, fields: Object.keys(patch) });
  return redactEmployeeDetail(row as unknown as Record<string, unknown>, viewer);
}
