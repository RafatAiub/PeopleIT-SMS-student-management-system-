// trx-receipt: parent fee TrxID gets an optional payment screenshot (file
// purpose fee_receipt) and a format warning instead of a hard block. Schools
// paying PeopleNIT get the same warning. Integration tests on the real test
// database; the local file provider writes to a temp folder, notifications are
// mocked and global fetch is blocked.
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Prisma, UserRole } from '@prisma/client';

jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import app from '../src/app';
import { env } from '../src/config/env';
import { setStorageForTests } from '../src/modules/files/storage';
import { LocalProvider } from '../src/modules/files/storage/local.provider';
import { checkTrxId } from '../src/modules/fees/manual/trxFormat';
import { prisma } from './helpers/fixtures';
import { p2Setup, p2Cleanup, makeInvoice, makeStudent, type P2Fixture } from './helpers/p2-fees-fixtures';

jest.setTimeout(180000);

const FILES = '/api/v1/files';
const FEES = '/api/v1/fees/manual';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const hourAgo = () => new Date(Date.now() - 3600_000).toISOString();
let seq = 0;
const bkashTrx = () => `R${String(Date.now() % 1e8).padStart(8, '0')}${++seq % 10}`;

describe('checkTrxId (pure)', () => {
  it('strips spaces and dashes, upper-cases, and checks the bKash shape', () => {
    expect(checkTrxId('BKASH', '9jk7 a1b2-c3')).toMatchObject({ normalized: '9JK7A1B2C3', ok: true });
    expect(checkTrxId('BKASH', '12345').ok).toBe(false);
    expect(checkTrxId('BKASH', '12345').expected).toBeTruthy();
  });
  it('checks Nagad (8 letters/digits) and Rocket (10 digits)', () => {
    expect(checkTrxId('NAGAD', '71A2B3C4').ok).toBe(true);
    expect(checkTrxId('NAGAD', '71A2B3C45').ok).toBe(false);
    expect(checkTrxId('ROCKET', '1234567890').ok).toBe(true);
    expect(checkTrxId('ROCKET', '12345ABCDE').ok).toBe(false);
  });
  it('a TrxID with no digit at all is flagged', () => {
    expect(checkTrxId('BKASH', 'ABCDEFGHIJ').ok).toBe(false);
  });
});

describe('trx-receipt integration', () => {
  let p: P2Fixture;
  let tmpRoot: string;
  let otherGuardianToken: string;
  let otherStudentId: string;
  const realFetch = global.fetch;
  const tok = (role: UserRole) => bearer(p.fx.usersByRole[role].token);

  /** upload-url → PUT → complete through the real HTTP API. */
  async function upload(headers: Record<string, string>, o: { purpose?: string; fileName?: string; contentType?: string; body?: Buffer; entityId?: string } = {}) {
    const body = o.body ?? PNG;
    const start = await request(app)
      .post(`${FILES}/upload-url`)
      .set(headers)
      .send({
        fileName: o.fileName ?? 'bkash.png',
        contentType: o.contentType ?? 'image/png',
        size: body.length,
        purpose: o.purpose ?? 'fee_receipt',
        ...(o.entityId ? { entityType: 'student', entityId: o.entityId } : {}),
      });
    if (start.status !== 201) return { status: start.status } as const;
    const put = await request(app).put(start.body.data.uploadUrl).set(headers).set('Content-Type', start.body.data.headers['Content-Type']).send(body);
    if (put.status !== 204) return { status: put.status } as const;
    const done = await request(app).post(`${FILES}/${start.body.data.fileId}/complete`).set(headers).send();
    return { status: done.status, id: start.body.data.fileId as string } as const;
  }

  const submitBody = (invoiceId: string, amount: number, extra: Record<string, unknown> = {}) => ({
    invoiceId,
    provider: 'BKASH',
    senderNumber: '01812345678',
    trxId: bkashTrx(),
    amount,
    paidAt: hourAgo(),
    ...extra,
  });

  beforeAll(async () => {
    global.fetch = (async () => {
      throw new Error('network is blocked in tests');
    }) as unknown as typeof fetch;
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'trx-receipt-'));
    setStorageForTests(new LocalProvider(tmpRoot));
    p = await p2Setup(`trxr-${Date.now()}`);
    await prisma.feeManualPaySettings.create({ data: { institutionId: p.fx.institutionId, enabled: true, bkashNumber: '01711111111', nagadNumber: '01722222222' } });

    // A second family in the same school: its own child and guardian login.
    const stranger = await makeStudent(p);
    otherStudentId = stranger.id;
    const gUser = await prisma.user.create({
      data: { institutionId: p.fx.institutionId, email: `g2.${p.fx.slug}@test.local`, passwordHash: 'x', role: UserRole.GUARDIAN, firstName: 'Other', lastName: 'Parent' },
    });
    const g = await prisma.guardian.create({
      data: { institutionId: p.fx.institutionId, userId: gUser.id, relationship: 'MOTHER', firstName: 'Other', lastName: 'Parent', phone: '01900000000' },
    });
    await prisma.guardianStudent.create({ data: { guardianId: g.id, studentId: stranger.id, isPrimary: true } });
    otherGuardianToken = jwt.sign(
      { sub: gUser.id, institutionId: p.fx.institutionId, role: UserRole.GUARDIAN, email: gUser.email },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '1h' },
    );
  });

  afterAll(async () => {
    global.fetch = realFetch;
    if (p) {
      const institutionId = p.fx.institutionId;
      await prisma.studentFeeSubmission.deleteMany({ where: { institutionId } });
      await prisma.payment.deleteMany({ where: { invoice: { institutionId } } });
      await prisma.fileObject.deleteMany({ where: { institutionId } });
      await prisma.feeManualPaySettings.deleteMany({ where: { institutionId } });
      await prisma.guardianStudent.deleteMany({ where: { student: { institutionId } } });
      await prisma.guardian.deleteMany({ where: { institutionId } });
      await p2Cleanup(p);
    }
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it('an odd-looking TrxID is accepted with formatWarning; a good one is not flagged', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 1000);
    const odd = await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 300, { trxId: 'abc-defg-hjk' }));
    expect(odd.status).toBe(201);
    expect(odd.body.data.formatWarning).toBe(true);
    const oddRow = await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id: odd.body.data.id } });
    expect(oddRow).toMatchObject({ formatWarning: true, trxId: 'ABCDEFGHJK' });

    const nagadOdd = await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 100, { provider: 'NAGAD', trxId: '71A2B3C45' }));
    expect(nagadOdd.status).toBe(201);
    expect(nagadOdd.body.data.formatWarning).toBe(true);

    const good = await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 300));
    expect(good.status).toBe(201);
    expect(good.body.data.formatWarning).toBe(false);

    // Junk that is not a TrxID at all is still refused.
    expect((await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 100, { trxId: '12' }))).status).toBe(422);
    expect((await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 100, { trxId: 'AB#123$XYZ' }))).status).toBe(422);
  });

  it('fee_receipt uploads: images and PDFs only, 5 MB max', async () => {
    const doc = await upload(tok(UserRole.GUARDIAN), {
      fileName: 'receipt.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      body: Buffer.from('PK\u0003\u0004 not really a docx'),
    });
    expect(doc.status).toBe(415);
    const big = await request(app)
      .post(`${FILES}/upload-url`)
      .set(tok(UserRole.GUARDIAN))
      .send({ fileName: 'big.png', contentType: 'image/png', size: 6 * 1024 * 1024, purpose: 'fee_receipt' });
    expect(big.status).toBe(413);
    expect((await upload(tok(UserRole.GUARDIAN), { fileName: 'r.pdf', contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF\n') })).status).toBe(200);
  });

  it('attaches a READY fee_receipt uploaded by the submitter; staff see it in the approvals list', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 800);
    const file = await upload(tok(UserRole.GUARDIAN));
    expect(file.status).toBe(200);
    const res = await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 800, { screenshotFileId: file.id }));
    expect(res.status).toBe(201);
    const row = await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.screenshotFileId).toBe(file.id);
    // The file is now tied to the child, so the family and fee staff can open it.
    const f = await prisma.fileObject.findUniqueOrThrow({ where: { id: file.id! } });
    expect(f).toMatchObject({ entityType: 'student', entityId: p.fx.studentId });

    const list = await request(app).get(`${FEES}/submissions`).query({ status: 'PENDING', pageSize: 100 }).set(tok(UserRole.ACCOUNTANT));
    expect(list.status).toBe(200);
    const item = list.body.data.rows.find((r: { id: string }) => r.id === res.body.data.id);
    expect(item.screenshot).toMatchObject({ fileId: file.id, url: `${FILES}/${file.id}/open`, contentType: 'image/png' });
    expect(item.formatWarning).toBe(false);

    const mine = await request(app).get(`${FEES}/submissions/mine`).set(tok(UserRole.GUARDIAN));
    expect(mine.body.data.find((r: { id: string }) => r.id === res.body.data.id).screenshot.fileId).toBe(file.id);

    // Who may open the receipt.
    expect((await request(app).get(`${FILES}/${file.id}`).set(tok(UserRole.ACCOUNTANT))).status).toBe(200);
    expect((await request(app).get(`${FILES}/${file.id}`).set(tok(UserRole.STUDENT))).status).toBe(200);
    expect((await request(app).get(`${FILES}/${file.id}`).set(tok(UserRole.ADMIN))).status).toBe(200);
    expect((await request(app).get(`${FILES}/${file.id}`).set(bearer(otherGuardianToken))).status).toBe(404);
    expect((await request(app).get(`${FILES}/${file.id}`).set(tok(UserRole.TEACHER))).status).toBe(404);
    expect((await request(app).get(`${FILES}/${file.id}/open`).query({ json: '1' }).set(bearer(otherGuardianToken))).status).toBe(404);
  });

  it("refuses a file another parent uploaded, a file of the wrong purpose, a missing file and another child's file", async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 900);
    const theirs = await upload(bearer(otherGuardianToken));
    expect(theirs.status).toBe(200);
    expect(
      (await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 100, { screenshotFileId: theirs.id }))).status,
    ).toBe(404);

    const general = await upload(tok(UserRole.GUARDIAN), { purpose: 'message' });
    expect(general.status).toBe(200);
    expect(
      (await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 100, { screenshotFileId: general.id }))).status,
    ).toBe(422);

    expect(
      (await request(app).post(`${FEES}/submissions`).set(tok(UserRole.GUARDIAN)).send(submitBody(inv.id, 100, { screenshotFileId: 'fnotarealfile000000000000' }))).status,
    ).toBe(404);

    // The other parent cannot attach a receipt to their own upload but our invoice either.
    expect((await request(app).post(`${FEES}/submissions`).set(bearer(otherGuardianToken)).send(submitBody(inv.id, 100, { screenshotFileId: theirs.id }))).status).toBe(404);

    // A receipt already tied to another child cannot be moved onto this invoice.
    const otherInv = await makeInvoice(p, otherStudentId, 500);
    const ok = await request(app).post(`${FEES}/submissions`).set(bearer(otherGuardianToken)).send(submitBody(otherInv.id, 100, { screenshotFileId: theirs.id }));
    expect(ok.status).toBe(201);
    const adminFile = await upload(tok(UserRole.ADMIN), { entityId: otherStudentId });
    expect(adminFile.status).toBe(200);
    expect((await request(app).post(`${FEES}/submissions`).set(tok(UserRole.ADMIN)).send(submitBody(inv.id, 100, { screenshotFileId: adminFile.id }))).status).toBe(404);

    // Nothing was saved for our invoice.
    expect(await prisma.studentFeeSubmission.count({ where: { invoiceId: inv.id } })).toBe(0);
  });

  it('a rejected submission keeps its file', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 700);
    const file = await upload(tok(UserRole.STUDENT));
    const s = await request(app).post(`${FEES}/submissions`).set(tok(UserRole.STUDENT)).send(submitBody(inv.id, 700, { screenshotFileId: file.id }));
    expect(s.status).toBe(201);
    const r = await request(app).post(`${FEES}/submissions/${s.body.data.id}/reject`).set(tok(UserRole.ACCOUNTANT)).send({ reason: 'TrxID not in statement' });
    expect(r.status).toBe(200);
    const row = await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id: s.body.data.id } });
    expect(row.screenshotFileId).toBe(file.id);
    expect((await prisma.fileObject.findUniqueOrThrow({ where: { id: file.id! } })).status).toBe('READY');
  });
});

describe('trx-receipt: schools paying PeopleNIT get the same warning', () => {
  it('stores formatWarning on ManualPaymentSubmission', async () => {
    const { submit } = await import('../src/modules/platformBilling/platformBilling.manual');
    const slug = `trxr-plat-${Date.now()}`;
    const inst = await prisma.institution.create({ data: { name: 'Trx plat', slug } });
    const admin = await prisma.user.create({ data: { institutionId: inst.id, email: `a.${slug}@test.local`, passwordHash: 'x', role: UserRole.ADMIN, firstName: 'A', lastName: 'B' } });
    const before = await prisma.platformManualPaySettings.findUnique({ where: { id: 'default' } });
    await prisma.platformManualPaySettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', enabled: true, bkashNumber: '01711111111' },
      update: { enabled: true, bkashNumber: '01711111111' },
    });
    const pack = await prisma.smsCreditPack.create({ data: { name: `Trx pack ${slug}`, units: 100, priceBdt: new Prisma.Decimal(500), isActive: true } });
    const paidAt = new Date(Date.now() + 6 * 3600_000 - 3600_000).toISOString().slice(0, 16);
    const realFetch = global.fetch;
    global.fetch = (async () => {
      throw new Error('network is blocked in tests');
    }) as unknown as typeof fetch;
    try {
      const odd = await submit(inst.id, admin.id, {
        kind: 'SMS_PACK', packId: pack.id, provider: 'BKASH', senderNumber: '01812345678', trxId: 'ABCDEFGHIJ', amount: 500, paidAt,
      } as never);
      expect(odd.formatWarning).toBe(true);
      const row = await prisma.manualPaymentSubmission.findUniqueOrThrow({ where: { id: odd.id } });
      expect(row.formatWarning).toBe(true);
    } finally {
      global.fetch = realFetch;
      await prisma.auditLog.deleteMany({ where: { institutionId: inst.id } }).catch(() => undefined);
      await prisma.manualPaymentSubmission.deleteMany({ where: { institutionId: inst.id } });
      await prisma.smsCreditPack.delete({ where: { id: pack.id } }).catch(() => undefined);
      if (before) await prisma.platformManualPaySettings.update({ where: { id: 'default' }, data: { enabled: before.enabled, bkashNumber: before.bkashNumber } });
      else await prisma.platformManualPaySettings.delete({ where: { id: 'default' } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { institutionId: inst.id } });
      await prisma.institution.delete({ where: { id: inst.id } }).catch(() => undefined);
    }
  });
});
