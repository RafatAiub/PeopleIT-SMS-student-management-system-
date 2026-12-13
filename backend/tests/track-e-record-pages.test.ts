import request from 'supertest';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import {
  daysInYear,
  groupTeachingSlots,
  leaveBalances,
  monthRange,
  recordAccess,
  summarizeAttendance,
} from '../src/modules/staff-record/logic';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Track E — staff/teacher record page (/api/v1/staff-record/:userId) and the
// student associations panel (/api/v1/staff-record/students/:id/associations).
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

// ── Pure helpers ──────────────────────────────────────────────────────────────
describe('Track E logic', () => {
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

  it('monthRange gives the UTC month window', () => {
    const r = monthRange(new Date('2026-12-13T10:00:00Z'));
    expect(r.month).toBe('2026-12');
    expect(r.start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(r.end.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('summarizeAttendance counts statuses, excludes leave from the % and sorts newest first', () => {
    const s = summarizeAttendance('2026-12', [
      { date: d('2026-12-01'), status: 'PRESENT' },
      { date: d('2026-12-03'), status: 'ABSENT' },
      { date: d('2026-12-02'), status: 'LATE' },
      { date: d('2026-12-04'), status: 'LEAVE' },
      { date: d('2026-12-05'), status: 'HALF_DAY' },
      { date: d('2026-12-06'), status: 'NONSENSE' },
    ]);
    expect(s).toMatchObject({ month: '2026-12', present: 1, absent: 1, late: 1, leave: 1, halfDay: 1, total: 5 });
    // (1 + 1 + 0.5) / 4 working days
    expect(s.percentage).toBe(62.5);
    expect(s.days.map((x) => x.date)).toEqual(['2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01']);
    expect(summarizeAttendance('2026-12', []).percentage).toBeNull();
  });

  it('daysInYear clips a range to the year', () => {
    expect(daysInYear(d('2026-03-01'), d('2026-03-03'), 2026)).toBe(3);
    expect(daysInYear(d('2025-12-30'), d('2026-01-02'), 2026)).toBe(2);
    expect(daysInYear(d('2025-12-30'), d('2026-01-02'), 2025)).toBe(2);
    expect(daysInYear(d('2025-01-01'), d('2025-01-05'), 2026)).toBe(0);
  });

  it('leaveBalances: approved = used, pending apart, types without entitlement skipped', () => {
    const types = [
      { id: 'cl', name: 'Casual', annualEntitlementDays: 10 },
      { id: 'sl', name: 'Sick', annualEntitlementDays: 2 },
      { id: 'up', name: 'Unpaid', annualEntitlementDays: null },
      { id: 'old', name: 'Old', annualEntitlementDays: 5, isActive: false },
    ];
    const reqs = [
      { leaveTypeId: 'cl', status: 'APPROVED', startDate: d('2026-02-01'), endDate: d('2026-02-03'), totalDays: 3 },
      { leaveTypeId: 'cl', status: 'PENDING', startDate: d('2026-05-01'), endDate: d('2026-05-02'), totalDays: 2 },
      { leaveTypeId: 'cl', status: 'REJECTED', startDate: d('2026-06-01'), endDate: d('2026-06-05'), totalDays: 5 },
      { leaveTypeId: 'cl', status: 'APPROVED', startDate: d('2025-12-31'), endDate: d('2026-01-01'), totalDays: 2 },
      { leaveTypeId: 'sl', status: 'APPROVED', startDate: d('2026-04-01'), endDate: d('2026-04-03'), totalDays: 3 },
      { leaveTypeId: 'up', status: 'APPROVED', startDate: d('2026-04-01'), endDate: d('2026-04-03'), totalDays: 3 },
    ];
    expect(leaveBalances(types, reqs, 2026)).toEqual([
      { leaveTypeId: 'cl', name: 'Casual', entitlement: 10, used: 4, pending: 2, remaining: 6 },
      { leaveTypeId: 'sl', name: 'Sick', entitlement: 2, used: 3, pending: 0, remaining: -1 },
    ]);
  });

  it('groupTeachingSlots counts periods per subject, class and section', () => {
    const g = groupTeachingSlots([
      { subject: 'Math', className: 'Class 10', sectionName: 'A' },
      { subject: 'Math', className: 'Class 10', sectionName: 'A' },
      { subject: 'Math', className: 'Class 9', sectionName: 'A' },
      { subject: 'English', className: 'Class 9', sectionName: 'A' },
    ]);
    expect(g).toEqual([
      { subject: 'English', className: 'Class 9', sectionName: 'A', periodsPerWeek: 1 },
      { subject: 'Math', className: 'Class 9', sectionName: 'A', periodsPerWeek: 1 },
      { subject: 'Math', className: 'Class 10', sectionName: 'A', periodsPerWeek: 2 },
    ]);
  });

  it('recordAccess: self, others, payroll and masking rules', () => {
    const admin = recordAccess({ userId: 'a', role: 'ADMIN', governed: false, rights: undefined }, 't');
    expect(admin).toMatchObject({ allowed: true, isSelf: false, canSeePayroll: true, canEdit: true, canSeeNid: true, canSeeBank: true });
    const teacherSelf = recordAccess({ userId: 't', role: 'TEACHER', governed: true, rights: { students: ['view'] } }, 't');
    expect(teacherSelf).toMatchObject({ allowed: true, isSelf: true, canViewOthers: false, canSeePayroll: false, canSeeNid: true, canSeeBank: true });
    expect(recordAccess({ userId: 't', role: 'TEACHER', governed: true, rights: { students: ['view'] } }, 'x').allowed).toBe(false);
    const acct = recordAccess({ userId: 'c', role: 'ACCOUNTANT', governed: true, rights: { staff: ['view'] } }, 't');
    expect(acct).toMatchObject({ allowed: true, canViewOthers: true, canSeePayroll: false, canEdit: false, canSeeNid: false, canSeeBank: false });
    const payer = recordAccess({ userId: 'c', role: 'ACCOUNTANT', governed: true, rights: { staff: ['view', 'approve'] } }, 't');
    expect(payer).toMatchObject({ canSeePayroll: true, canSeeBank: true });
    expect(recordAccess({ userId: 's', role: 'STUDENT', governed: false, rights: undefined }, 's').allowed).toBe(false);
    expect(recordAccess({ userId: 'g', role: 'GUARDIAN', governed: false, rights: undefined }, 't').allowed).toBe(false);
  });
});

// ── API ───────────────────────────────────────────────────────────────────────
describe('Track E record pages API', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let teacherRowId: string;
  let staffProfileId: string;
  let sectionId: string;
  let enquiryId: string;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const teacherUserId = () => a.usersByRole.TEACHER.userId;
  const get = (f: InstitutionFixture, role: Role, userId: string) => request(app).get(`/api/v1/staff-record/${userId}`).set(auth(f, role));
  const assoc = (f: InstitutionFixture, role: Role, studentId: string) =>
    request(app).get(`/api/v1/staff-record/students/${studentId}/associations`).set(auth(f, role));

  beforeAll(async () => {
    a = await createTestInstitution('tea');
    b = await createTestInstitution('teb');
    clearAccessCache();
    const institutionId = a.institutionId;
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();

    const teacher = await prisma.teacher.create({ data: { userId: teacherUserId(), qualification: 'MSc Math', employeeId: 'T-001' } });
    teacherRowId = teacher.id;
    const branch = await prisma.branch.create({ data: { institutionId, name: `Main ${Date.now()}` } });
    const cls = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 8' } });
    const section = await prisma.section.create({ data: { classId: cls.id, name: 'A', classTeacherId: teacher.id } });
    sectionId = section.id;
    await prisma.student.update({ where: { id: a.studentId }, data: { classId: cls.id, sectionId: section.id } });
    await prisma.timetableSlot.createMany({
      data: [
        { institutionId, branchId: branch.id, dayOfWeek: 'SUNDAY', startTime: '09:00', endTime: '09:45', className: 'Class 8', sectionName: 'A', subject: 'Math', teacherId: teacher.id },
        { institutionId, branchId: branch.id, dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '09:45', className: 'Class 8', sectionName: 'A', subject: 'Math', teacherId: teacher.id },
      ],
    });
    const staff = await prisma.staffProfile.create({
      data: { institutionId, userId: teacherUserId(), designation: 'Senior Teacher', baseSalary: 30000, department: 'Science' },
    });
    staffProfileId = staff.id;
    await prisma.payrollRecord.create({
      data: { institutionId, staffId: staff.id, payPeriod: 'November 2026', baseSalary: 30000, netAmount: 30000, status: 'PAID', paymentMethod: 'BANK' },
    });
    await prisma.staffAttendance.createMany({
      data: [
        { institutionId, staffUserId: teacherUserId(), date: new Date(Date.UTC(year, month, 1)), status: 'PRESENT' },
        { institutionId, staffUserId: teacherUserId(), date: new Date(Date.UTC(year, month, 2)), status: 'LATE' },
      ],
    });
    const casual = await prisma.leaveType.create({ data: { institutionId, name: `Casual ${Date.now()}`, annualEntitlementDays: 10 } });
    await prisma.leaveRequest.create({
      data: {
        institutionId,
        applicantUserId: teacherUserId(),
        leaveTypeId: casual.id,
        startDate: new Date(Date.UTC(year, 0, 5)),
        endDate: new Date(Date.UTC(year, 0, 7)),
        totalDays: 3,
        reason: 'Family event',
        status: 'APPROVED',
      },
    });
    await prisma.employeeDetail.create({
      data: { institutionId, userId: teacherUserId(), nameBn: 'শিক্ষক', nidNumber: '1990123456789', bankAccountNumber: '123456789' },
    });
    const enquiry = await prisma.admissionEnquiry.create({
      data: { institutionId, studentName: 'Student Fixture', phone: '01711111111', convertedStudentId: a.studentId },
    });
    enquiryId = enquiry.id;
  }, 120_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      const where = { institutionId: f.institutionId };
      await prisma.admissionEnquiry.deleteMany({ where }).catch(() => undefined);
      await prisma.familyStudent.deleteMany({ where }).catch(() => undefined);
      await prisma.familyGuardian.deleteMany({ where }).catch(() => undefined);
      await prisma.family.deleteMany({ where }).catch(() => undefined);
      await prisma.payrollRecord.deleteMany({ where }).catch(() => undefined);
      await prisma.staffProfile.deleteMany({ where }).catch(() => undefined);
      await prisma.staffAttendance.deleteMany({ where }).catch(() => undefined);
      await prisma.leaveRequest.deleteMany({ where }).catch(() => undefined);
      await prisma.leaveType.deleteMany({ where }).catch(() => undefined);
      await prisma.employeeDetail.deleteMany({ where }).catch(() => undefined);
      await prisma.timetableSlot.deleteMany({ where }).catch(() => undefined);
    }
    await prisma.student.update({ where: { id: a.studentId }, data: { classId: null, sectionId: null } }).catch(() => undefined);
    await prisma.section.updateMany({ where: { id: sectionId }, data: { classTeacherId: null } }).catch(() => undefined);
    await prisma.teacher.deleteMany({ where: { id: teacherRowId } }).catch(() => undefined);
    await cleanupInstitution(a);
    await cleanupInstitution(b);
    await disconnectFixtures();
  }, 120_000);

  it('admin reads a teacher record with every section', async () => {
    const res = await get(a, 'ADMIN', teacherUserId());
    expect(res.status).toBe(200);
    const r = res.body.data;
    expect(r.profile).toMatchObject({ userId: teacherUserId(), role: 'TEACHER', teacherId: teacherRowId, staffProfileId, nameBn: 'শিক্ষক' });
    expect(r.employment).toMatchObject({ designation: 'Senior Teacher', department: 'Science', qualification: 'MSc Math', baseSalary: 30000 });
    expect(r.bdDetails.nidNumber).toBe('1990123456789');
    expect(r.bdDetails.bankAccountNumber).toBe('123456789');
    expect(r.classTeacherOf).toEqual([expect.objectContaining({ sectionId, sectionName: 'A', className: 'Class 8', studentCount: 1 })]);
    expect(r.subjects).toEqual([{ subject: 'Math', className: 'Class 8', sectionName: 'A', periodsPerWeek: 2 }]);
    expect(r.periodsPerWeek).toBe(2);
    expect(r.attendanceSummary).toMatchObject({ present: 1, late: 1, total: 2, percentage: 100 });
    expect(r.attendanceSummary.days).toHaveLength(2);
    expect(r.leave.requests).toHaveLength(1);
    expect(r.leave.requests[0]).toMatchObject({ status: 'APPROVED', totalDays: 3 });
    expect(r.leave.balances).toEqual([expect.objectContaining({ entitlement: 10, used: 3, remaining: 7 })]);
    expect(r.payroll).toHaveLength(1);
    expect(r.payroll[0]).toMatchObject({ payPeriod: 'November 2026', netAmount: 30000, status: 'PAID', paymentMethod: 'BANK' });
    expect(r).toMatchObject({ canSeePayroll: true, canEdit: true, canViewOthers: true, isSelf: false });
  });

  it('teacher reads their own record without payroll, with their own NID and bank', async () => {
    const res = await get(a, 'TEACHER', teacherUserId());
    expect(res.status).toBe(200);
    const r = res.body.data;
    expect(r).toMatchObject({ isSelf: true, canSeePayroll: false, canEdit: false, canViewOthers: false, payroll: null });
    expect(r.employment.baseSalary).toBeNull();
    expect(r.bdDetails.nidNumber).toBe('1990123456789');
    expect(r.leave.requests).toHaveLength(1);
  });

  it("teacher may not open another staff member's record", async () => {
    const res = await get(a, 'TEACHER', a.usersByRole.LIBRARIAN.userId);
    expect(res.status).toBe(403);
    const admin = await get(a, 'TEACHER', a.usersByRole.ADMIN.userId);
    expect(admin.status).toBe(403);
  });

  it('accountant (staff view, no approve by default) sees the record but no payroll and masked NID/bank', async () => {
    const res = await get(a, 'ACCOUNTANT', teacherUserId());
    expect(res.status).toBe(200);
    const r = res.body.data;
    expect(r).toMatchObject({ canSeePayroll: false, payroll: null, canEdit: false, canViewOthers: true });
    expect(r.employment.baseSalary).toBeNull();
    expect(r.bdDetails.nidNumber).toBeNull();
    expect(r.bdDetails.nidHidden).toBe(true);
    expect(r.bdDetails.bankAccountNumber).toBeNull();
    expect(r.bdDetails.bankHidden).toBe(true);
  });

  it("librarian (no staff view) may open only their own record", async () => {
    expect((await get(a, 'LIBRARIAN', teacherUserId())).status).toBe(403);
    const own = await get(a, 'LIBRARIAN', a.usersByRole.LIBRARIAN.userId);
    expect(own.status).toBe(200);
    expect(own.body.data.classTeacherOf).toEqual([]);
    expect(own.body.data.profile.teacherId).toBeNull();
  });

  it("another school's admin gets 404", async () => {
    expect((await get(b, 'ADMIN', teacherUserId())).status).toBe(404);
  });

  it('student and guardian get 403', async () => {
    expect((await get(a, 'STUDENT', teacherUserId())).status).toBe(403);
    expect((await get(a, 'GUARDIAN', teacherUserId())).status).toBe(403);
    expect((await get(a, 'STUDENT', a.usersByRole.STUDENT.userId)).status).toBe(403);
  });

  it('a student or guardian account is not a staff record (404) and unknown ids are 404', async () => {
    expect((await get(a, 'ADMIN', a.usersByRole.STUDENT.userId)).status).toBe(404);
    expect((await get(a, 'ADMIN', a.usersByRole.GUARDIAN.userId)).status).toBe(404);
    expect((await get(a, 'ADMIN', 'does-not-exist')).status).toBe(404);
  });

  it('admin sees every student association', async () => {
    const res = await assoc(a, 'ADMIN', a.studentId);
    expect(res.status).toBe(200);
    const r = res.body.data;
    expect(r.classTeacher).toMatchObject({ userId: teacherUserId(), teacherId: teacherRowId });
    expect(r.section).toMatchObject({ id: sectionId, name: 'A', className: 'Class 8' });
    expect(r.guardians).toEqual([expect.objectContaining({ id: a.guardianId })]);
    expect(r.enquiry).toMatchObject({ id: enquiryId });
    expect(Array.isArray(r.siblings)).toBe(true);
  });

  it('teacher sees class teacher and guardians but not the enquiry', async () => {
    const res = await assoc(a, 'TEACHER', a.studentId);
    expect(res.status).toBe(200);
    expect(res.body.data.classTeacher).toMatchObject({ userId: teacherUserId() });
    expect(res.body.data.guardians).toHaveLength(1);
    expect(res.body.data.enquiry).toBeNull();
    expect(res.body.data.canSeeEnquiry).toBe(false);
  });

  it('librarian gets no guardians or family; student/guardian get 403; other school 404', async () => {
    const lib = await assoc(a, 'LIBRARIAN', a.studentId);
    expect(lib.status).toBe(200);
    expect(lib.body.data.guardians).toBeNull();
    expect(lib.body.data.family).toBeNull();
    expect(lib.body.data.siblings).toBeNull();
    expect((await assoc(a, 'STUDENT', a.studentId)).status).toBe(403);
    expect((await assoc(a, 'GUARDIAN', a.studentId)).status).toBe(403);
    expect((await assoc(b, 'ADMIN', a.studentId)).status).toBe(404);
  });

  it('rejects an over-long id with 422', async () => {
    expect((await get(a, 'ADMIN', 'x'.repeat(80))).status).toBe(422);
  });
});
