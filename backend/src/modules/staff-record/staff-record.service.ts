import { prisma } from '../../config/prisma';
import { NotFoundError, PermissionDeniedError } from '../../utils/AppError';
import { hasRight } from '../permissions/permissions.catalog';
import type { Access } from '../permissions/permissions.access';
import { familyIdForStudent } from '../families/families.service';
import { getEmployeeDetail, getMyEmployeeDetail } from '../employee-details/employee-details.service';
import {
  NON_STAFF_ROLES,
  groupTeachingSlots,
  leaveBalances,
  monthRange,
  recordAccess,
  summarizeAttendance,
  type RecordViewer,
} from './logic';

// =============================================================================
// Track E — read model for the staff/teacher record page and the student
// "Associations" panel. Every query is scoped by institutionId; nested reads of
// branch-owned models (Section, TimetableSlot, Student) also go through the T6
// branch middleware.
// =============================================================================

export interface Viewer extends RecordViewer {
  institutionId: string;
  branchIds: string[] | null;
}

export function viewerFrom(user: { sub: string; role: string }, institutionId: string, access: Access | null | undefined): Viewer {
  return {
    userId: user.sub,
    role: user.role,
    institutionId,
    governed: !!access?.governed,
    rights: access?.rights,
    branchIds: access?.branchIds ?? null,
  };
}

const num = (v: unknown) => (v == null ? null : Number(v));

export async function getStaffRecord(viewer: Viewer, userId: string, now = new Date()) {
  const access = recordAccess(viewer, userId);
  if (!access.allowed) throw new PermissionDeniedError('staff', 'view');
  const { institutionId } = viewer;

  const user = await prisma.user.findFirst({
    where: { id: userId, institutionId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      avatarUrl: true,
      role: true,
      isActive: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
      branchId: true,
      branch: { select: { id: true, name: true } },
      customRole: { select: { id: true, name: true, nameBn: true } },
      teacherProfile: {
        select: {
          id: true,
          employeeId: true,
          qualification: true,
          subjectExpertise: true,
          joiningDate: true,
          gender: true,
          dateOfBirth: true,
          address: true,
          permanentAddress: true,
          canManageStudents: true,
        },
      },
      staffProfile: {
        select: {
          id: true,
          institutionId: true,
          employeeId: true,
          department: true,
          designation: true,
          joiningDate: true,
          baseSalary: true,
          status: true,
          gender: true,
          dateOfBirth: true,
          address: true,
          staffRole: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!user || NON_STAFF_ROLES.has(user.role)) throw new NotFoundError('Teacher or staff member not found');
  // T6: a branch-limited viewer only sees people of their branches (unassigned people stay visible).
  if (!access.isSelf && viewer.branchIds && user.branchId && !viewer.branchIds.includes(user.branchId)) {
    throw new NotFoundError('Teacher or staff member not found');
  }

  const teacher = user.teacherProfile;
  const staff = user.staffProfile && user.staffProfile.institutionId === institutionId ? user.staffProfile : null;
  const { start, end, month } = monthRange(now);
  const year = now.getUTCFullYear();

  const [bd, sections, slots, attendance, leaveRequests, leaveTypes, payroll] = await Promise.all([
    access.isSelf
      ? getMyEmployeeDetail(institutionId, userId)
      : getEmployeeDetail(institutionId, userId, { canSeeNid: access.canSeeNid, canSeeBank: access.canSeeBank }),
    teacher
      ? prisma.section.findMany({
          where: { classTeacherId: teacher.id, class: { branch: { institutionId } } },
          select: { id: true, name: true, class: { select: { id: true, name: true, level: true, branch: { select: { id: true, name: true } } } }, _count: { select: { students: true } } },
          orderBy: [{ class: { level: 'asc' } }, { name: 'asc' }],
        })
      : Promise.resolve([]),
    teacher
      ? prisma.timetableSlot.findMany({ where: { institutionId, teacherId: teacher.id }, select: { subject: true, className: true, sectionName: true } })
      : Promise.resolve([]),
    prisma.staffAttendance.findMany({
      where: { institutionId, staffUserId: userId, date: { gte: start, lt: end } },
      select: { date: true, status: true, checkIn: true, checkOut: true, note: true },
    }),
    prisma.leaveRequest.findMany({
      where: { institutionId, applicantUserId: userId },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        totalDays: true,
        reason: true,
        status: true,
        reviewedAt: true,
        reviewerComment: true,
        createdAt: true,
        leaveTypeId: true,
        leaveType: { select: { id: true, name: true, color: true, isPaid: true } },
      },
      orderBy: { startDate: 'desc' },
      take: 50,
    }),
    prisma.leaveType.findMany({
      where: { institutionId, isActive: true },
      select: { id: true, name: true, annualEntitlementDays: true, isActive: true },
      orderBy: { name: 'asc' },
    }),
    access.canSeePayroll && staff
      ? prisma.payrollRecord.findMany({
          where: { institutionId, staffId: staff.id },
          select: {
            id: true,
            payPeriod: true,
            baseSalary: true,
            allowances: true,
            deductions: true,
            netAmount: true,
            status: true,
            paidAt: true,
            paymentMethod: true,
            payslipNo: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 12,
        })
      : Promise.resolve(null),
  ]);

  // Balances use this year's requests (the list above is capped at 50).
  const yearRequests = await prisma.leaveRequest.findMany({
    where: {
      institutionId,
      applicantUserId: userId,
      status: { in: ['APPROVED', 'PENDING'] },
      startDate: { lte: new Date(Date.UTC(year, 11, 31)) },
      endDate: { gte: new Date(Date.UTC(year, 0, 1)) },
    },
    select: { leaveTypeId: true, status: true, startDate: true, endDate: true, totalDays: true },
  });

  return {
    profile: {
      userId: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      nameBn: (bd.nameBn as string | null) ?? null,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: user.role,
      customRole: user.customRole,
      isActive: user.isActive,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      branch: user.branch,
      teacherId: teacher?.id ?? null,
      staffProfileId: staff?.id ?? null,
    },
    employment: {
      employeeId: staff?.employeeId ?? teacher?.employeeId ?? null,
      designation: staff?.designation ?? staff?.staffRole?.name ?? null,
      department: staff?.department ?? null,
      staffRole: staff?.staffRole ?? null,
      joiningDate: staff?.joiningDate ?? teacher?.joiningDate ?? null,
      staffStatus: staff?.status ?? null,
      gender: staff?.gender ?? teacher?.gender ?? null,
      dateOfBirth: staff?.dateOfBirth ?? teacher?.dateOfBirth ?? null,
      address: staff?.address ?? teacher?.address ?? null,
      permanentAddress: teacher?.permanentAddress ?? null,
      qualification: teacher?.qualification ?? null,
      subjectExpertise: teacher?.subjectExpertise ?? null,
      canManageStudents: teacher?.canManageStudents ?? null,
      baseSalary: access.canSeePayroll && staff ? num(staff.baseSalary) : null,
    },
    bdDetails: bd,
    classTeacherOf: sections.map((s) => ({
      sectionId: s.id,
      sectionName: s.name,
      classId: s.class.id,
      className: s.class.name,
      branch: s.class.branch,
      studentCount: s._count.students,
    })),
    subjects: groupTeachingSlots(slots),
    periodsPerWeek: slots.length,
    attendanceSummary: summarizeAttendance(month, attendance),
    leave: {
      year,
      requests: leaveRequests.map(({ leaveTypeId: _ignored, ...r }) => r),
      balances: leaveBalances(leaveTypes, yearRequests, year),
    },
    payroll: payroll
      ? payroll.map((p) => ({
          ...p,
          baseSalary: Number(p.baseSalary),
          allowances: Number(p.allowances),
          deductions: Number(p.deductions),
          netAmount: Number(p.netAmount),
        }))
      : null,
    canSeePayroll: access.canSeePayroll,
    canEdit: access.canEdit,
    canViewOthers: access.canViewOthers,
    isSelf: access.isSelf,
  };
}

// ── Student associations ─────────────────────────────────────────────────────

/** Roles that may open a student profile (same as GET /students/:id). */
export const STUDENT_READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN'];
const FAMILY_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT', 'TEACHER']);

function can(viewer: Viewer, feature: string, action = 'view') {
  if (viewer.role === 'ADMIN' || viewer.role === 'SUPER_ADMIN') return true;
  return viewer.governed ? hasRight(viewer.rights, feature, action) : false;
}

/**
 * Family, siblings, guardians, class teacher and the admissions enquiry of a
 * student — each part only when the viewer may see it:
 *   guardians   guardians view (not the librarian's minimal lookup)
 *   family      families view + the families module's own access rule (teachers: own sections)
 *   siblings    with the family
 *   classTeacher any viewer of the student
 *   enquiry     ADMIN / SUPER_ADMIN (enquiries are admin-only)
 */
export async function getStudentAssociations(viewer: Viewer, studentId: string) {
  if (!STUDENT_READ_ROLES.includes(viewer.role)) throw new PermissionDeniedError('students', 'view');
  if (!can(viewer, 'students')) throw new PermissionDeniedError('students', 'view');
  const { institutionId } = viewer;

  const student = await prisma.student.findFirst({
    where: { id: studentId, institutionId },
    select: {
      id: true,
      section: {
        select: {
          id: true,
          name: true,
          class: { select: { id: true, name: true } },
          classTeacher: { select: { id: true, user: { select: { id: true, firstName: true, lastName: true, phone: true, institutionId: true } } } },
        },
      },
      guardians: {
        select: {
          isPrimary: true,
          relationship: true,
          guardian: { select: { id: true, firstName: true, lastName: true, phone: true, email: true, relationship: true } },
        },
      },
    },
  });
  if (!student) throw new NotFoundError('Student not found');

  const showGuardians = viewer.role !== 'LIBRARIAN' && can(viewer, 'guardians');
  const guardians = showGuardians
    ? [...student.guardians]
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
        .map((g) => ({
          id: g.guardian.id,
          name: `${g.guardian.firstName} ${g.guardian.lastName}`.trim(),
          relationship: g.relationship || g.guardian.relationship || null,
          phone: g.guardian.phone ?? null,
          email: g.guardian.email ?? null,
          isPrimary: g.isPrimary,
        }))
    : null;

  let family: { id: string; name: string } | null = null;
  let siblings: { id: string; studentId: string; name: string; className: string | null; sectionName: string | null }[] | null = null;
  if (FAMILY_ROLES.has(viewer.role) && can(viewer, 'families')) {
    let familyId: string | null = null;
    try {
      familyId = (await familyIdForStudent({ institutionId, userId: viewer.userId, role: viewer.role }, studentId)).familyId;
    } catch {
      familyId = null; // not allowed (e.g. a teacher outside their sections)
    }
    siblings = [];
    if (familyId) {
      const f = await prisma.family.findFirst({ where: { id: familyId, institutionId }, select: { id: true, name: true } });
      if (f) {
        family = f;
        const others = await prisma.familyStudent.findMany({ where: { familyId, institutionId, studentId: { not: studentId } }, select: { studentId: true } });
        if (others.length) {
          const rows = await prisma.student.findMany({
            where: { institutionId, id: { in: others.map((o) => o.studentId) } },
            select: { id: true, studentId: true, firstName: true, lastName: true, class: { select: { name: true } }, section: { select: { name: true } } },
            orderBy: { firstName: 'asc' },
          });
          siblings = rows.map((s) => ({
            id: s.id,
            studentId: s.studentId,
            name: `${s.firstName} ${s.lastName}`.trim(),
            className: s.class?.name ?? null,
            sectionName: s.section?.name ?? null,
          }));
        }
      }
    }
  }

  const ct = student.section?.classTeacher;
  const classTeacher =
    ct && ct.user.institutionId === institutionId
      ? { userId: ct.user.id, teacherId: ct.id, name: `${ct.user.firstName} ${ct.user.lastName}`.trim(), phone: ct.user.phone ?? null }
      : null;

  let enquiry: { id: string; studentName: string; status: string; createdAt: Date } | null = null;
  if (viewer.role === 'ADMIN' || viewer.role === 'SUPER_ADMIN') {
    const e = await prisma.admissionEnquiry.findFirst({
      where: { institutionId, convertedStudentId: studentId },
      select: { id: true, studentName: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    if (e) enquiry = { id: e.id, studentName: e.studentName, status: String(e.status), createdAt: e.createdAt };
  }

  return {
    studentId: student.id,
    section: student.section ? { id: student.section.id, name: student.section.name, className: student.section.class.name } : null,
    classTeacher,
    guardians,
    family,
    siblings,
    enquiry,
    canSeeEnquiry: viewer.role === 'ADMIN' || viewer.role === 'SUPER_ADMIN',
  };
}
