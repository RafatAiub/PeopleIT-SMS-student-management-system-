import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { env } from '../src/config/env';
import { clearModuleCache } from '../src/modules/institution/modules.service';
import { DEFAULT_CHANNELS } from '../src/modules/notifications/notifications.service';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// class-discussions: a feed per class. Teachers of the class (section class
// teacher or timetable slot) and admins post to the whole class or one
// section; students (parents use the student login) read and comment.
// Real Postgres (own test DB), run with:
//   SKIP_DOTENV=true DATABASE_URL=…/sms_test_class_discussions \
//   node ../node_modules/jest/bin/jest.js --runInBand tests/class-discussions.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

const sign = (sub: string, institutionId: string, role: UserRole, email: string) =>
  jwt.sign({ sub, institutionId, role, email }, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES_IN as any });

async function waitFor<T>(fn: () => Promise<T>, ok: (v: T) => boolean, ms = 15_000): Promise<T> {
  const until = Date.now() + ms;
  let v = await fn();
  while (!ok(v) && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 200));
    v = await fn();
  }
  return v;
}

describe('class discussions', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let class7: string;
  let sec7A: string;
  let sec7B: string;
  let class8: string;
  let bClass: string;
  // Extra accounts: a timetable teacher of class 7, a student in 7B.
  let t7 = { userId: '', token: '' };
  let s7b = { userId: '', token: '' };

  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const base = '/api/v1/class-discussions';

  beforeAll(async () => {
    a = await createTestInstitution('cd-a');
    b = await createTestInstitution('cd-b');
    const pw = await bcrypt.hash('Test1234!', 4);

    const branch = await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Main' } });
    const c7 = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 7', level: 7 } });
    const c8 = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 8', level: 8 } });
    class7 = c7.id;
    class8 = c8.id;
    sec7A = (await prisma.section.create({ data: { classId: class7, name: 'A' } })).id;
    sec7B = (await prisma.section.create({ data: { classId: class7, name: 'B' } })).id;

    // Fixture TEACHER = class teacher of 8A only.
    const teacher8 = await prisma.teacher.create({ data: { userId: a.usersByRole.TEACHER.userId } });
    await prisma.section.create({ data: { classId: class8, name: 'A', classTeacherId: teacher8.id } });

    // A second teacher who teaches class 7 section A in the timetable.
    const u7 = await prisma.user.create({
      data: { institutionId: a.institutionId, email: `t7.${a.slug}@test.local`, passwordHash: pw, role: 'TEACHER', firstName: 'Rina', lastName: 'Akter' },
    });
    const teacher7 = await prisma.teacher.create({ data: { userId: u7.id } });
    await prisma.timetableSlot.create({
      data: { institutionId: a.institutionId, branchId: branch.id, dayOfWeek: 'SUNDAY', startTime: '09:00', endTime: '09:45', className: 'Class 7', sectionName: 'A', subject: 'Maths', teacherId: teacher7.id },
    });
    t7 = { userId: u7.id, token: sign(u7.id, a.institutionId, 'TEACHER', u7.email) };

    // Fixture STUDENT is in 7A (their guardian is linked); another student in 7B.
    await prisma.student.update({ where: { id: a.studentId }, data: { classId: class7, sectionId: sec7A, branchId: branch.id } });
    const u7b = await prisma.user.create({
      data: { institutionId: a.institutionId, email: `s7b.${a.slug}@test.local`, passwordHash: pw, role: 'STUDENT', firstName: 'Karim', lastName: 'Uddin' },
    });
    await prisma.student.create({
      data: { institutionId: a.institutionId, userId: u7b.id, studentId: `S7B-${a.slug}`, firstName: 'Karim', lastName: 'Uddin', classId: class7, sectionId: sec7B, branchId: branch.id },
    });
    s7b = { userId: u7b.id, token: sign(u7b.id, a.institutionId, 'STUDENT', u7b.email) };

    const bBranch = await prisma.branch.create({ data: { institutionId: b.institutionId, name: 'Main' } });
    bClass = (await prisma.class.create({ data: { branchId: bBranch.id, name: 'Class 7', level: 7 } })).id;
  });

  afterAll(async () => {
    // Let the last post's fire-and-forget notifications land before cleanup.
    await new Promise((r) => setTimeout(r, 2000));
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.classPostComment.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.classPost.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.fileObject.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.timetableSlot.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.guardianStudent.deleteMany({ where: { student: { institutionId: f.institutionId } } });
      await prisma.student.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.section.updateMany({ where: { class: { branch: { institutionId: f.institutionId } } }, data: { classTeacherId: null } });
      await prisma.teacher.deleteMany({ where: { user: { institutionId: f.institutionId } } });
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  const post = (token: string, body: object) => request(app).post(`${base}/posts`).set(as(token)).send(body);
  const feed = (token: string, classId: string, extra = '') => request(app).get(`${base}/posts?classId=${classId}${extra}`).set(as(token));

  let wholeClassPostId: string;
  let sectionBPostId: string;

  it('lets the timetable teacher post to the whole class and an admin post to one section', async () => {
    const r1 = await post(t7.token, { classId: class7, body: 'Bring your geometry box tomorrow.' });
    expect(r1.status).toBe(201);
    wholeClassPostId = r1.body.data.id;
    expect(r1.body.data.sectionId).toBeNull();

    const r2 = await post(a.usersByRole.ADMIN.token, { classId: class7, sectionId: sec7B, body: 'Section B: science fair groups are up.' });
    expect(r2.status).toBe(201);
    sectionBPostId = r2.body.data.id;
  });

  it('refuses a teacher of class 8 posting to class 7 (403)', async () => {
    const res = await post(a.usersByRole.TEACHER.token, { classId: class7, body: 'Hello' });
    expect(res.status).toBe(403);
    // …but their own class works.
    expect((await post(a.usersByRole.TEACHER.token, { classId: class8, body: 'Class 8 notice' })).status).toBe(201);
  });

  it('validates the body and section (422)', async () => {
    expect((await post(t7.token, { classId: class7, body: '   ' })).status).toBe(422);
    expect((await post(t7.token, { classId: class7, body: 'x'.repeat(5001) })).status).toBe(422);
    expect((await post(t7.token, { classId: class7, sectionId: 'nope', body: 'Hi' })).status).toBe(422);
  });

  it('a student of 7A sees class-wide posts only, not section B or class 8 posts', async () => {
    const res = await feed(a.usersByRole.STUDENT.token, class7);
    expect(res.status).toBe(200);
    const ids = res.body.data.posts.map((p: { id: string }) => p.id);
    expect(ids).toContain(wholeClassPostId);
    expect(ids).not.toContain(sectionBPostId);

    // The 7B student sees both.
    const b7 = await feed(s7b.token, class7);
    expect(b7.body.data.posts.map((p: { id: string }) => p.id)).toEqual(expect.arrayContaining([wholeClassPostId, sectionBPostId]));

    // Class 8's feed is closed to a class 7 student.
    expect((await feed(a.usersByRole.STUDENT.token, class8)).status).toBe(403);

    // The class list shows only their own class.
    const classes = await request(app).get(`${base}/classes`).set(auth(a, 'STUDENT'));
    expect(classes.status).toBe(200);
    expect(classes.body.data.map((c: { classId: string }) => c.classId)).toEqual([class7]);
  });

  it('a guardian with their own login sees the child\'s class feed', async () => {
    const res = await feed(a.usersByRole.GUARDIAN.token, class7);
    expect(res.status).toBe(200);
    const ids = res.body.data.posts.map((p: { id: string }) => p.id);
    expect(ids).toContain(wholeClassPostId);
    expect(ids).not.toContain(sectionBPostId);
  });

  it('notifies each student in the audience once (IN_APP + PUSH by default)', async () => {
    expect(DEFAULT_CHANNELS.CLASS_POST).toEqual(['IN_APP', 'PUSH']);
    const count = (userId: string, postId: string) =>
      prisma.notification.count({ where: { institutionId: a.institutionId, recipientUserId: userId, type: 'CLASS_POST', data: { path: ['postId'], equals: postId } } });

    // Section B post: the 7B student is told, the 7A student and their guardian are not.
    expect(await waitFor(() => count(s7b.userId, sectionBPostId), (n) => n > 0)).toBe(1);
    expect(await count(a.studentUserId, sectionBPostId)).toBe(0);
    expect(await count(a.usersByRole.GUARDIAN.userId, sectionBPostId)).toBe(0);

    // Whole-class post: both students and the linked guardian, once each; never the author.
    expect(await waitFor(() => count(a.studentUserId, wholeClassPostId), (n) => n > 0)).toBe(1);
    expect(await waitFor(() => count(a.usersByRole.GUARDIAN.userId, wholeClassPostId), (n) => n > 0)).toBe(1);
    expect(await waitFor(() => count(s7b.userId, wholeClassPostId), (n) => n > 0)).toBe(1);
    expect(await count(t7.userId, wholeClassPostId)).toBe(0);
  });

  let commentId: string;

  it('students comment; comments off → 422', async () => {
    const c = await request(app).post(`${base}/posts/${wholeClassPostId}/comments`).set(auth(a, 'STUDENT')).send({ body: 'Okay, sir!' });
    expect(c.status).toBe(201);
    commentId = c.body.data.id;

    // A student cannot comment on a post they cannot see.
    expect((await request(app).post(`${base}/posts/${sectionBPostId}/comments`).set(auth(a, 'STUDENT')).send({ body: 'hi' })).status).toBe(404);

    const off = await request(app).patch(`${base}/posts/${wholeClassPostId}`).set(as(t7.token)).send({ commentsOff: true });
    expect(off.status).toBe(200);
    const blocked = await request(app).post(`${base}/posts/${wholeClassPostId}/comments`).set(as(s7b.token)).send({ body: 'Me too' });
    expect(blocked.status).toBe(422);
    await request(app).patch(`${base}/posts/${wholeClassPostId}`).set(as(t7.token)).send({ commentsOff: false });
  });

  it('a hidden comment is not returned to students but is to the teacher', async () => {
    const report = await request(app).post(`${base}/comments/${commentId}/report`).set(as(s7b.token)).send({});
    expect(report.status).toBe(200);

    // Students cannot hide comments; another class's teacher cannot either.
    expect((await request(app).post(`${base}/comments/${commentId}/hide`).set(auth(a, 'STUDENT')).send({ hidden: true })).status).toBe(403);
    expect((await request(app).post(`${base}/comments/${commentId}/hide`).set(auth(a, 'TEACHER')).send({ hidden: true })).status).toBe(404);

    const hide = await request(app).post(`${base}/comments/${commentId}/hide`).set(as(t7.token)).send({ hidden: true });
    expect(hide.status).toBe(200);

    const forStudent = await feed(s7b.token, class7);
    const p1 = forStudent.body.data.posts.find((p: { id: string }) => p.id === wholeClassPostId);
    expect(p1.comments.map((c: { id: string }) => c.id)).not.toContain(commentId);

    const forTeacher = await feed(t7.token, class7);
    const p2 = forTeacher.body.data.posts.find((p: { id: string }) => p.id === wholeClassPostId);
    const c = p2.comments.find((x: { id: string }) => x.id === commentId);
    expect(c).toMatchObject({ hidden: true, reported: true, author: { role: 'STUDENT' } });
  });

  it('pins and deletes: author or moderator only', async () => {
    // The class 8 teacher cannot touch a class 7 post.
    expect((await request(app).delete(`${base}/posts/${wholeClassPostId}`).set(auth(a, 'TEACHER'))).status).toBe(404);
    expect((await request(app).patch(`${base}/posts/${wholeClassPostId}`).set(auth(a, 'STUDENT')).send({ pinned: true })).status).toBe(403);

    const pin = await request(app).patch(`${base}/posts/${wholeClassPostId}`).set(as(t7.token)).send({ pinned: true });
    expect(pin.status).toBe(200);
    const res = await feed(t7.token, class7);
    expect(res.body.data.posts[0].id).toBe(wholeClassPostId);

    const del = await request(app).delete(`${base}/posts/${sectionBPostId}`).set(as(t7.token)); // moderator of class 7
    expect(del.status).toBe(200);
    const after = await feed(s7b.token, class7);
    expect(after.body.data.posts.map((p: { id: string }) => p.id)).not.toContain(sectionBPostId);
  });

  it('attachments: class_post files open for class members only', async () => {
    const file = await prisma.fileObject.create({
      data: {
        institutionId: a.institutionId, uploadedById: t7.userId, key: `inst/${a.institutionId}/class_post/2026/12/fcd1-worksheet.pdf`,
        originalName: 'worksheet.pdf', contentType: 'application/pdf', size: 10, purpose: 'class_post', status: 'READY',
      },
    });
    // Someone else's file cannot be attached.
    const other = await prisma.fileObject.create({
      data: {
        institutionId: a.institutionId, uploadedById: a.usersByRole.TEACHER.userId, key: `inst/${a.institutionId}/class_post/2026/12/fcd2-x.pdf`,
        originalName: 'x.pdf', contentType: 'application/pdf', size: 10, purpose: 'class_post', status: 'READY',
      },
    });
    expect((await post(t7.token, { classId: class7, sectionId: sec7A, body: 'Worksheet', attachmentFileIds: [other.id] })).status).toBe(422);

    const r = await post(t7.token, { classId: class7, sectionId: sec7A, body: 'Worksheet', attachmentFileIds: [file.id] });
    expect(r.status).toBe(201);
    expect(r.body.data.attachments).toHaveLength(1);
    const linked = await prisma.fileObject.findUnique({ where: { id: file.id } });
    expect(linked).toMatchObject({ entityType: 'class_post', entityId: r.body.data.id });

    const open = (token: string) => request(app).get(`/api/v1/files/${file.id}`).set(as(token));
    expect((await open(a.usersByRole.STUDENT.token)).status).toBe(200); // 7A
    expect((await open(s7b.token)).status).toBe(404); // 7B: post targets 7A
    expect((await open(a.usersByRole.TEACHER.token)).status).toBe(404); // class 8 teacher
  });

  it('another school cannot see or touch a post (404) and cannot post to another school\'s class', async () => {
    expect((await request(app).post(`${base}/posts/${wholeClassPostId}/comments`).set(auth(b, 'ADMIN')).send({ body: 'x' })).status).toBe(404);
    expect((await request(app).delete(`${base}/posts/${wholeClassPostId}`).set(auth(b, 'ADMIN'))).status).toBe(404);
    expect((await feed(b.usersByRole.ADMIN.token, class7)).status).toBe(404);
    expect((await post(b.usersByRole.ADMIN.token, { classId: class7, body: 'x' })).status).toBe(404);
    expect((await post(a.usersByRole.ADMIN.token, { classId: bClass, body: 'x' })).status).toBe(404);
  });

  it('module off → 403', async () => {
    await prisma.institution.update({ where: { id: a.institutionId }, data: { modules: { class_discussions: false } } });
    clearModuleCache(a.institutionId);
    try {
      const res = await feed(a.usersByRole.STUDENT.token, class7);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    } finally {
      await prisma.institution.update({ where: { id: a.institutionId }, data: { modules: {} } });
      clearModuleCache(a.institutionId);
    }
  });
});
