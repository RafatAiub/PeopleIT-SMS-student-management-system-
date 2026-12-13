import request from 'supertest';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Track D — Bangladesh default fields: validation and who may see NID / bank.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
const mobile = () => `017${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

describe('Track D Bangladesh default fields', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let sectionId: string;
  let classId: string;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });

  beforeAll(async () => {
    a = await createTestInstitution('bda');
    b = await createTestInstitution('bdb');
    clearAccessCache();
    const branch = await prisma.branch.create({ data: { institutionId: a.institutionId, name: `Main ${uniq()}` } });
    const cls = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 6' } });
    const section = await prisma.section.create({ data: { classId: cls.id, name: 'A' } });
    classId = cls.id;
    sectionId = section.id;
  }, 60_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      await prisma.employeeDetail.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.subjectOffering.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.subject.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.academicYear.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  }, 60_000);

  const admit = (body: Record<string, unknown>) =>
    request(app)
      .post('/api/v1/students')
      .set(auth(a, 'ADMIN'))
      .send({
        studentId: `BD-${uniq()}`,
        firstName: 'Rahim',
        lastName: 'Uddin',
        email: `bd.${uniq()}@test.local`,
        password: 'Str0ngPass2026',
        classId,
        sectionId,
        ...body,
      });

  // ── Student ───────────────────────────────────────────────────────────────
  describe('student fields', () => {
    let studentRowId: string;

    it('admin saves every BD field and reads it back', async () => {
      const res = await admit({
        nameBn: 'রহিম উদ্দিন',
        birthRegistrationNo: '2012 2692 5123 45678',
        fatherNameEn: 'Karim Uddin',
        fatherNameBn: 'করিম উদ্দিন',
        motherNameEn: 'Amena Begum',
        motherNameBn: 'আমেনা বেগম',
        fatherNid: '1990123456789',
        motherNid: '1234567890',
        phone: '+880 1712-345678',
        presentDivision: 'Dhaka',
        presentDistrict: 'Gazipur',
        presentUpazila: 'Kaliakair',
        presentUnion: 'Mouchak',
        presentVillage: 'Purbapara',
        presentPostOffice: 'Mouchak',
        presentPostCode: '1751',
        permanentDivision: 'Rajshahi',
        permanentPostCode: '6000',
      });
      expect(res.status).toBe(201);
      studentRowId = res.body.data.id;
      const got = await request(app).get(`/api/v1/students/${studentRowId}`).set(auth(a, 'ADMIN'));
      expect(got.status).toBe(200);
      const s = got.body.data;
      expect(s.nameBn).toBe('রহিম উদ্দিন');
      expect(s.birthRegistrationNo).toBe('20122692512345678');
      expect(s.fatherNid).toBe('1990123456789');
      expect(s.motherNid).toBe('1234567890');
      expect(s.phone).toBe('01712345678');
      expect(s.presentDivision).toBe('Dhaka');
      expect(s.presentPostCode).toBe('1751');
      expect(s.permanentDivision).toBe('Rajshahi');
      expect(s.nidHidden).toBeUndefined();
    });

    it.each([
      ['fatherNid', '12345', 'NID must be 10, 13 or 17 digits'],
      ['motherNid', '12345678901', 'NID must be 10, 13 or 17 digits'],
      ['birthRegistrationNo', '1234567890123456', 'Birth registration number must be 17 digits'],
      ['nameBn', 'Rahim Uddin', 'Use Bangla script for this name'],
      ['fatherNameBn', 'রহিম123', 'Use Bangla script for this name'],
      ['phone', '01234', 'Enter a BD mobile number like 01XXXXXXXXX'],
      ['presentPostCode', '12345', 'Post code must be 4 digits'],
      ['presentDivision', 'Atlantis', ''],
    ])('rejects a bad %s', async (field, value, message) => {
      const res = await admit({ [field]: value });
      expect(res.status).toBe(422);
      if (message) expect(JSON.stringify(res.body)).toContain(message);
    });

    it('accepts 17-digit NIDs and clears a field with an empty string', async () => {
      const res = await request(app)
        .put(`/api/v1/students/${studentRowId}`)
        .set(auth(a, 'ADMIN'))
        .send({ fatherNid: '19901234567890123', presentUnion: '' });
      expect(res.status).toBe(200);
      expect(res.body.data.fatherNid).toBe('19901234567890123');
      expect(res.body.data.presentUnion).toBeNull();
    });

    it('teacher and accountant get parents\' NIDs as null with nidHidden', async () => {
      for (const role of ['TEACHER', 'ACCOUNTANT'] as const) {
        const res = await request(app).get(`/api/v1/students/${studentRowId}`).set(auth(a, role));
        expect(res.status).toBe(200);
        expect(res.body.data.fatherNid).toBeNull();
        expect(res.body.data.motherNid).toBeNull();
        expect(res.body.data.nidHidden).toBe(true);
        // Non-sensitive BD fields stay visible.
        expect(res.body.data.nameBn).toBe('রহিম উদ্দিন');
        expect(res.body.data.birthRegistrationNo).toBe('20122692512345678');
      }
    });

    it('a teacher saving the form cannot change or wipe the parents\' NIDs', async () => {
      const res = await request(app)
        .put(`/api/v1/students/${studentRowId}`)
        .set(auth(a, 'TEACHER'))
        .send({ fatherNid: null, motherNid: '9999999999', fatherNameEn: 'Karim U.' });
      expect(res.status).toBe(200);
      expect(res.body.data.fatherNid).toBeNull(); // redacted in the response
      const row = await prisma.student.findUnique({ where: { id: studentRowId }, select: { fatherNid: true, motherNid: true, fatherNameEn: true } });
      expect(row).toEqual({ fatherNid: '19901234567890123', motherNid: '1234567890', fatherNameEn: 'Karim U.' });
    });

    it('librarian lookup never includes BD fields', async () => {
      const res = await request(app).get(`/api/v1/students/${studentRowId}`).set(auth(a, 'LIBRARIAN'));
      expect(res.status).toBe(200);
      expect(res.body.data.fatherNid).toBeUndefined();
      expect(res.body.data.birthRegistrationNo).toBeUndefined();
      expect(res.body.data.presentVillage).toBeUndefined();
    });

    it('another school cannot read the student', async () => {
      expect((await request(app).get(`/api/v1/students/${studentRowId}`).set(auth(b, 'ADMIN'))).status).toBe(404);
    });
  });

  // ── Guardian ──────────────────────────────────────────────────────────────
  describe('guardian fields', () => {
    it('validates NID, BD phone and Bangla name; stores phone as 01XXXXXXXXX', async () => {
      const base = { firstName: 'Karim', lastName: 'Uddin', relationship: 'FATHER' };
      const bad = [
        { ...base, phone: '12345' },
        { ...base, phone: mobile(), nidNumber: '123' },
        { ...base, phone: mobile(), nameBn: 'Karim' },
      ];
      for (const body of bad) {
        expect((await request(app).post('/api/v1/guardians').set(auth(a, 'ADMIN')).send(body)).status).toBe(422);
      }
      const ok = await request(app)
        .post('/api/v1/guardians')
        .set(auth(a, 'ADMIN'))
        .send({ ...base, phone: '8801812345678', nidNumber: '1234 5678 90', nameBn: 'করিম উদ্দিন' });
      expect(ok.status).toBe(201);
      expect(ok.body.data.phone).toBe('01812345678');
      expect(ok.body.data.nidNumber).toBe('1234567890');
      expect(ok.body.data.nameBn).toBe('করিম উদ্দিন');

      const acc = await request(app).get(`/api/v1/guardians/${ok.body.data.id}`).set(auth(a, 'ACCOUNTANT'));
      expect(acc.status).toBe(200);
      expect(acc.body.data.nidNumber).toBeNull();
      expect(acc.body.data.nidHidden).toBe(true);
      expect(acc.body.data.nameBn).toBe('করিম উদ্দিন');
    });
  });

  // ── Teacher / staff official details ─────────────────────────────────────
  describe('employee details', () => {
    const full = {
      nameBn: 'আব্দুল করিম',
      fatherNameEn: 'Abdul Malek',
      fatherNameBn: 'আব্দুল মালেক',
      nidNumber: '19851234567890123',
      employmentType: 'PERMANENT',
      firstJoiningDate: '2010-01-15',
      mpoStatus: 'MPO',
      mpoIndexNumber: 'N-123456',
      mpoEnlistingDate: '2012-07-01',
      payScaleGrade: '10',
      bankName: 'Sonali Bank',
      bankBranchName: 'Gazipur',
      bankRoutingNumber: '200270522',
      bankAccountName: 'Abdul Karim',
      bankAccountNumber: '0123-456789',
      educationHistory: [
        { degree: 'SSC', board: 'Dhaka', passingYear: 2000, result: '4.50' },
        { degree: 'MASTERS', institution: 'National University', subject: 'Bangla', passingYear: 2008, result: 'Second class' },
      ],
    };

    it('admin saves and reads all details for a teacher', async () => {
      const teacherUserId = a.usersByRole.TEACHER.userId;
      const put = await request(app).put(`/api/v1/employee-details/${teacherUserId}`).set(auth(a, 'ADMIN')).send(full);
      expect(put.status).toBe(200);
      const got = await request(app).get(`/api/v1/employee-details/${teacherUserId}`).set(auth(a, 'ADMIN'));
      expect(got.status).toBe(200);
      expect(got.body.data.nidNumber).toBe('19851234567890123');
      expect(got.body.data.bankAccountNumber).toBe('0123-456789');
      expect(got.body.data.mpoStatus).toBe('MPO');
      expect(got.body.data.educationHistory).toHaveLength(2);
      expect(String(got.body.data.firstJoiningDate)).toMatch(/^2010-01-15/);
    });

    it('rejects bad NID, routing number, pay grade, MPO status and education rows', async () => {
      const uid = a.usersByRole.TEACHER.userId;
      const bad: Record<string, unknown>[] = [
        { nidNumber: '123456' },
        { bankRoutingNumber: '12345' },
        { payScaleGrade: '21' },
        { mpoStatus: 'PRIVATE' },
        { nameBn: 'Abdul' },
        { educationHistory: [{ degree: 'PHD', passingYear: 1900 }] },
        { educationHistory: [{ degree: 'NOPE' }] },
      ];
      for (const body of bad) {
        const res = await request(app).put(`/api/v1/employee-details/${uid}`).set(auth(a, 'ADMIN')).send(body);
        expect(res.status).toBe(422);
      }
    });

    it('accountant reads details but NID and bank come back hidden', async () => {
      const res = await request(app).get(`/api/v1/employee-details/${a.usersByRole.TEACHER.userId}`).set(auth(a, 'ACCOUNTANT'));
      expect(res.status).toBe(200);
      expect(res.body.data.nidNumber).toBeNull();
      expect(res.body.data.bankAccountNumber).toBeNull();
      expect(res.body.data.bankRoutingNumber).toBeNull();
      expect(res.body.data.nidHidden).toBe(true);
      expect(res.body.data.bankHidden).toBe(true);
      expect(res.body.data.nameBn).toBe('আব্দুল করিম');
    });

    it('teachers, librarians, students and guardians cannot read or write anyone else\'s details', async () => {
      const uid = a.usersByRole.ACCOUNTANT.userId;
      for (const role of ['TEACHER', 'LIBRARIAN', 'STUDENT', 'GUARDIAN'] as const) {
        expect((await request(app).get(`/api/v1/employee-details/${uid}`).set(auth(a, role))).status).toBe(403);
      }
      expect((await request(app).put(`/api/v1/employee-details/${uid}`).set(auth(a, 'ACCOUNTANT')).send({ nameBn: 'হিসাব' })).status).toBe(403);
    });

    it('the teacher sees their own details in full via /me', async () => {
      const res = await request(app).get('/api/v1/employee-details/me').set(auth(a, 'TEACHER'));
      expect(res.status).toBe(200);
      expect(res.body.data.nidNumber).toBe('19851234567890123');
      expect(res.body.data.bankAccountNumber).toBe('0123-456789');
    });

    it('students, guardians and other schools\' users are not employees here', async () => {
      expect((await request(app).get(`/api/v1/employee-details/${a.usersByRole.STUDENT.userId}`).set(auth(a, 'ADMIN'))).status).toBe(404);
      expect((await request(app).put(`/api/v1/employee-details/${a.usersByRole.GUARDIAN.userId}`).set(auth(a, 'ADMIN')).send({ nameBn: 'অভিভাবক' })).status).toBe(404);
      expect((await request(app).get(`/api/v1/employee-details/${a.usersByRole.TEACHER.userId}`).set(auth(b, 'ADMIN'))).status).toBe(404);
    });
  });

  // ── Institution ──────────────────────────────────────────────────────────
  describe('institution profile', () => {
    it('admin saves type, board, codes and structured address; bad values are refused', async () => {
      const ok = await request(app).put('/api/v1/institution/website').set(auth(a, 'ADMIN')).send({
        nameBn: 'টেস্ট উচ্চ বিদ্যালয়',
        eiin: '108123',
        institutionType: 'SECONDARY',
        educationBoard: 'DHAKA',
        boardInstituteCode: '1234',
        boardCentreCode: '101',
        addressDivision: 'Dhaka',
        addressDistrict: 'Gazipur',
        addressUpazila: 'Sreepur',
        addressUnion: 'Ward 3',
        addressPostCode: '1740',
      });
      expect(ok.status).toBe(200);
      const got = await request(app).get('/api/v1/institution/website').set(auth(a, 'TEACHER'));
      expect(got.body.data.educationBoard).toBe('DHAKA');
      expect(got.body.data.addressPostCode).toBe('1740');
      expect(got.body.data.eiin).toBe('108123');

      for (const body of [{ eiin: 'ABC' }, { institutionType: 'UNIVERSITY' }, { educationBoard: 'MARS' }, { addressPostCode: '17' }, { nameBn: 'Test School' }]) {
        expect((await request(app).put('/api/v1/institution/website').set(auth(a, 'ADMIN')).send(body)).status).toBe(422);
      }
      expect((await request(app).put('/api/v1/institution/website').set(auth(a, 'TEACHER')).send({ eiin: '100000' })).status).toBe(403);
    });
  });

  // ── Other objects ────────────────────────────────────────────────────────
  describe('subjects, fee heads and leave types', () => {
    it('subject code + Bangla name, offering mark distribution', async () => {
      const subj = await request(app).post('/api/v1/curriculum/subjects').set(auth(a, 'ADMIN')).send({ name: `Bangla 1st ${uniq()}`, code: '101', nameBn: 'বাংলা প্রথম পত্র' });
      expect(subj.status).toBe(201);
      expect(subj.body.data.code).toBe('101');
      const off = await prisma.subjectOffering.create({ data: { institutionId: a.institutionId, className: 'Class 9', subjectId: subj.body.data.id } });
      const ok = await request(app).patch(`/api/v1/curriculum/offerings/${off.id}`).set(auth(a, 'ADMIN')).send({ subjectType: 'COMPULSORY', cqMax: 70, mcqMax: 30, cqPass: 23, mcqPass: 10 });
      expect(ok.status).toBe(200);
      expect(Number(ok.body.data.cqMax)).toBe(70);
      expect((await request(app).patch(`/api/v1/curriculum/offerings/${off.id}`).set(auth(a, 'ADMIN')).send({ cqMax: 70, cqPass: 80 })).status).toBe(422);
      expect((await request(app).patch(`/api/v1/curriculum/offerings/${off.id}`).set(auth(b, 'ADMIN')).send({ subjectType: 'GROUP' })).status).toBe(404);
    });

    it('fee category head type and leave entitlement', async () => {
      const fee = await request(app).post('/api/v1/fees/categories').set(auth(a, 'ADMIN')).send({ name: `Tuition ${uniq()}`, amount: 500, frequency: 'MONTHLY', feeHeadType: 'TUITION' });
      expect([200, 201]).toContain(fee.status);
      expect(fee.body.data.feeHeadType).toBe('TUITION');
      expect((await request(app).post('/api/v1/fees/categories').set(auth(a, 'ADMIN')).send({ name: 'X', amount: 1, frequency: 'MONTHLY', feeHeadType: 'BRIBE' })).status).toBe(422);

      const leave = await request(app).post('/api/v1/leave/types').set(auth(a, 'ADMIN')).send({ name: `Casual ${uniq()}`, annualEntitlementDays: 10, carryForward: true });
      expect([200, 201]).toContain(leave.status);
      expect(leave.body.data.annualEntitlementDays).toBe(10);
      expect(leave.body.data.carryForward).toBe(true);
      await prisma.leaveType.deleteMany({ where: { institutionId: a.institutionId } });
    });
  });
});
