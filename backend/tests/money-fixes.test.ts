// =============================================================================
// money-fixes (2026-12-23 money audit) — one test per finding, on a real
// Postgres (row / advisory locks are the thing under test). Run with:
//   cd backend
//   set SKIP_DOTENV=true& set EMAIL_ENABLED=false& set SMS_ENABLED=false&
//   set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_money_fixes?connect_timeout=120
//   node ../node_modules/jest/bin/jest.js --runInBand --testTimeout=600000 tests/money-fixes.test.ts
// The AI fee-recovery finding (16) lives in tests/ai-fee-recovery.test.ts.
// =============================================================================
jest.mock('../src/modules/notifications/notifications.service', () => ({
  __esModule: true,
  notifySafe: jest.fn(),
  notify: jest.fn().mockResolvedValue(undefined),
  buildDedupeKey: (...p: string[]) => p.join(':'),
}));
jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../src/queues/reminderQueue', () => ({
  __esModule: true,
  scheduleFeeDueReminders: jest.fn(),
}));
const gateway = { calls: 0, ok: true };
jest.mock('../src/modules/billing/gateways/sslcommerz.client', () => {
  const actual = jest.requireActual('../src/modules/billing/gateways/sslcommerz.client');
  return {
    __esModule: true,
    ...actual,
    SslCommerzClient: {
      ...actual.SslCommerzClient,
      initiateRefund: jest.fn(async () => {
        gateway.calls += 1;
        await new Promise((r) => setTimeout(r, 300)); // the gateway is slow
        return gateway.ok
          ? { success: true, refundRefId: `RR-${gateway.calls}`, gatewayStatus: 'success', raw: { ok: true } }
          : { success: false, errorReason: 'Gateway down', raw: { ok: false } };
      }),
    },
  };
});

import request from 'supertest';
import { Prisma } from '@prisma/client';
import app from '../src/app';
import { generateBulkInvoices } from '../src/modules/fees/bulk/bulk.service';
import { FeeService } from '../src/modules/fees/fee.service';
import { recordFamilyOffline } from '../src/modules/families/families.payments';
import { approveSubmission } from '../src/modules/fees/manual/manualFee.service';
import { collect } from '../src/modules/fees/student-fees/studentFees.counter';
import { recordRefund, reversePayment } from '../src/modules/fees/student-fees/studentFees.adjust';
import { initiateRefund } from '../src/modules/billing/billing.service';
import * as ledger from '../src/modules/ledger/ledger.service';
import { processPayroll, payPayroll } from '../src/modules/hr/hr.service';
import * as tutor from '../src/modules/coaching/tutorPayouts.service';
import { overpaymentMarker } from '../src/modules/fees/reconciliation/reconciliation.service';
import { prisma } from './helpers/fixtures';
import { makeInvoice, makeStudent, p2Cleanup, p2Setup, type P2Fixture } from './helpers/p2-fees-fixtures';

jest.setTimeout(600_000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const statusOf = (r: PromiseSettledResult<unknown>) => (r.status === 'fulfilled' ? 200 : (r.reason as { statusCode?: number })?.statusCode ?? 500);

describe('money-fixes', () => {
  let p: P2Fixture;
  let I: string;
  let adminId: string;
  const admin = () => ({ institutionId: I, userId: adminId, role: 'ADMIN' });
  const accountant = () => ({ institutionId: I, userId: p.fx.usersByRole.ACCOUNTANT.userId, role: 'ACCOUNTANT' });

  beforeAll(async () => {
    p = await p2Setup(`money-${Date.now()}`);
    I = p.fx.institutionId;
    adminId = p.fx.usersByRole.ADMIN.userId;
  }, 300_000);

  afterAll(async () => {
    const where = { institutionId: I };
    const steps: Array<() => Promise<unknown>> = [
      () => prisma.tutorPayout.deleteMany({ where }),
      () => prisma.tutorSession.deleteMany({ where }),
      () => prisma.coachingBatch.deleteMany({ where }),
      () => prisma.ledgerEntry.deleteMany({ where }),
      () => prisma.ledgerCategory.deleteMany({ where }),
      () => prisma.ledgerSettings.deleteMany({ where }),
      () => prisma.ledgerAccount.deleteMany({ where }),
      () => prisma.payrollRecord.deleteMany({ where }),
      () => prisma.staffProfile.deleteMany({ where }),
      () => prisma.studentFeeSubmission.deleteMany({ where }),
      () => prisma.feeRefund.deleteMany({ where }),
      () => prisma.paymentReversal.deleteMany({ where }),
      () => prisma.familyPaymentAllocation.deleteMany({ where: { familyPayment: where } }),
      () => prisma.familyPayment.deleteMany({ where }),
      () => prisma.familyStudent.deleteMany({ where }),
      () => prisma.family.deleteMany({ where }),
      () => prisma.subscriptionPayment.deleteMany({ where }),
      () => prisma.subscription.deleteMany({ where }),
    ];
    for (const s of steps) await s().catch(() => undefined);
    await p2Cleanup(p);
    await prisma.$disconnect();
  }, 300_000);

  // ── 1. Bulk invoicing run twice at once ───────────────────────────────────
  it('1: two class-wide bulk runs at the same moment bill each student once', async () => {
    const branch = await prisma.branch.create({ data: { institutionId: I, name: 'Bulk branch' } });
    const klass = await prisma.class.create({ data: { branchId: branch.id, name: 'Bulk class' } });
    const kids = [];
    for (let k = 0; k < 6; k++) kids.push(await makeStudent(p, { classId: klass.id }));
    const dto = {
      classId: klass.id,
      period: '2027-01',
      dueDate: new Date('2027-01-10T00:00:00Z').toISOString(),
      items: [{ feeCategoryId: p.tuitionId, amount: 1000 }],
      applyConcessions: false,
    };
    const results = await Promise.allSettled([1, 2, 3].map(() => generateBulkInvoices(I, adminId, dto)));
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    for (const kid of kids) {
      expect(await prisma.invoice.count({ where: { institutionId: I, studentId: kid.id, status: { not: 'CANCELLED' } } })).toBe(1);
    }
  });

  // ── 2. Family offline split vs. a counter payment at the same time ────────
  it('2: a family split payment waits for the invoice lock and refuses to overpay', async () => {
    const kid = await makeStudent(p);
    const fam = await prisma.family.create({ data: { institutionId: I, name: 'Race family', source: 'MANUAL' } });
    await prisma.familyStudent.create({ data: { institutionId: I, familyId: fam.id, studentId: kid.id } });
    const inv = await makeInvoice(p, kid.id, 1000);

    // A "counter payment" holds the invoice row lock, records ৳700, commits.
    let familyResult: Promise<unknown> | null = null;
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${inv.id} FOR UPDATE`;
        familyResult = recordFamilyOffline(admin(), fam.id, { amount: 1000, method: 'CASH' }).then(
          (v) => ({ ok: true, v }),
          (e) => ({ ok: false, e }),
        );
        await sleep(2500); // the family payment is now waiting on (or past) the invoice
        await tx.payment.create({ data: { invoiceId: inv.id, amount: 700, method: 'CASH', recordedBy: adminId, status: 'COMPLETED' } });
        await tx.invoice.update({ where: { id: inv.id }, data: { paidAmount: 700, dueAmount: 300, status: 'PARTIAL' } });
      },
      { timeout: 60_000, maxWait: 30_000 },
    );
    const r = (await familyResult!) as { ok: boolean };
    expect(r.ok).toBe(false);
    const after = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(Number(after.paidAmount)).toBe(700);
  });

  // ── 3. One TrxID settling two invoices ────────────────────────────────────
  describe('3: one bKash/Nagad TrxID settles one payment only', () => {
    const submission = (invoiceId: string, studentId: string, trxId: string, status: 'PENDING' | 'APPROVED' = 'PENDING', paidAt = new Date()) =>
      prisma.studentFeeSubmission.create({
        data: {
          institutionId: I,
          invoiceId,
          studentId,
          provider: 'BKASH',
          senderNumber: '01711111111',
          trxId,
          trxKey: trxId,
          amount: 500,
          paidAt,
          submittedById: p.fx.usersByRole.GUARDIAN.userId,
          status,
        },
      });

    it('approve refuses (409) a TrxID a counter bKash payment already used', async () => {
      const kid = await makeStudent(p);
      const a = await makeInvoice(p, kid.id, 500);
      const b = await makeInvoice(p, kid.id, 500);
      await collect(accountant(), { studentId: kid.id, allocations: [{ invoiceId: a.id, amount: 500 }], method: 'BKASH_PERSONAL', reference: 'tx9a-8b7c6d' });
      const sub = await submission(b.id, kid.id, 'TX9A8B7C6D');
      await expect(approveSubmission(I, sub.id, adminId)).rejects.toMatchObject({ statusCode: 409 });
      const after = await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id: sub.id } });
      expect(after.status).toBe('PENDING');
      expect(Number((await prisma.invoice.findUniqueOrThrow({ where: { id: b.id } })).paidAmount)).toBe(0);
    });

    it('the counter refuses a bKash reference used by an approved or pending TrxID submission', async () => {
      const kid = await makeStudent(p);
      const a = await makeInvoice(p, kid.id, 500);
      const b = await makeInvoice(p, kid.id, 500);
      const sub = await submission(a.id, kid.id, 'QW12ER34TY');
      await expect(
        collect(accountant(), { studentId: kid.id, allocations: [{ invoiceId: b.id, amount: 500 }], method: 'BKASH_PERSONAL', reference: 'qw12 er34ty' }),
      ).rejects.toMatchObject({ statusCode: 409 });
      await approveSubmission(I, sub.id, adminId);
      await expect(
        collect(accountant(), { studentId: kid.id, allocations: [{ invoiceId: b.id, amount: 500 }], method: 'BKASH_PERSONAL', reference: 'QW12ER34TY' }),
      ).rejects.toMatchObject({ statusCode: 409 });
      // A cash payment with any note-like reference is not a TrxID: allowed.
      await collect(accountant(), { studentId: kid.id, allocations: [{ invoiceId: b.id, amount: 100 }], method: 'CASH', reference: 'QW12ER34TY' });
    });

    it('the counter refuses a bKash reference a COMPLETED bKash payment already used', async () => {
      const kid = await makeStudent(p);
      const a = await makeInvoice(p, kid.id, 500);
      const b = await makeInvoice(p, kid.id, 500);
      await collect(accountant(), { studentId: kid.id, allocations: [{ invoiceId: a.id, amount: 200 }], method: 'BKASH_PERSONAL', reference: 'ZX98CV76BN' });
      await expect(
        collect(accountant(), { studentId: kid.id, allocations: [{ invoiceId: b.id, amount: 200 }], method: 'BKASH_PERSONAL', reference: 'zx98cv76bn' }),
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  // ── 4 + 5. Subscription refunds ───────────────────────────────────────────
  describe('4/5: subscription refunds', () => {
    let payId: string;
    beforeAll(async () => {
      const plan = await prisma.plan.create({ data: { name: 'MF plan', slug: `mf-${p.fx.slug}`.slice(0, 60) } });
      const sub = await prisma.subscription.create({ data: { institutionId: I, planId: plan.id, billingCycle: 'MONTHLY', status: 'ACTIVE' } });
      const pay = await prisma.subscriptionPayment.create({
        data: { subscriptionId: sub.id, institutionId: I, amount: 3000, billingCycle: 'MONTHLY', status: 'SUCCESS', rawGatewayResponse: { bank_tran_id: 'BTX-1' } },
      });
      payId = pay.id;
    });

    it('5: a refund above the amount paid is refused with 422 and never reaches the gateway', async () => {
      gateway.calls = 0;
      await expect(initiateRefund(adminId, payId, { refundAmount: 3000.01, refundRemarks: 'Too much refund' })).rejects.toMatchObject({ statusCode: 422 });
      expect(gateway.calls).toBe(0);
    });

    it('4: a gateway failure releases the claim so the refund can be retried', async () => {
      gateway.calls = 0;
      gateway.ok = false;
      await expect(initiateRefund(adminId, payId, { refundAmount: 1000, refundRemarks: 'School closed' })).rejects.toMatchObject({ statusCode: 400 });
      const row = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: payId } });
      expect(row.refundRefId).toBeNull();
      gateway.ok = true;
    });

    it('4: two refund clicks at once reach SSLCommerz once; the other gets 409', async () => {
      gateway.calls = 0;
      const results = await Promise.allSettled([
        initiateRefund(adminId, payId, { refundAmount: 1000, refundRemarks: 'School closed' }),
        initiateRefund(adminId, payId, { refundAmount: 1000, refundRemarks: 'School closed' }),
      ]);
      expect(results.map(statusOf).sort()).toEqual([200, 409]);
      expect(gateway.calls).toBe(1);
      const row = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: payId } });
      expect(row.refundRefId).toBe('RR-1');
      // A third click later is refused too.
      await expect(initiateRefund(adminId, payId, { refundAmount: 1000, refundRemarks: 'School closed' })).rejects.toMatchObject({ statusCode: 409 });
      expect(gateway.calls).toBe(1);
    });
  });

  // ── 6. Ledger: overpayment refund then reversal ───────────────────────────
  it('6: overpayment refund then reversal — ledger cash out equals the real cash out', async () => {
    const kid = await makeStudent(p);
    // ৳1000 taken on a ৳800 invoice: ৳200 overpayment.
    const inv = await prisma.invoice.create({
      data: { institutionId: I, studentId: kid.id, invoiceNo: `MF6-${p.fx.slug}`.slice(0, 60), totalAmount: 800, paidAmount: 800, dueAmount: 0, dueDate: new Date(), status: 'PAID' },
    });
    const pay = await prisma.payment.create({
      data: { invoiceId: inv.id, amount: 1000, method: 'CASH', recordedBy: adminId, status: 'COMPLETED', notes: `Counter ${overpaymentMarker(200)}` },
    });
    await recordRefund(admin(), pay.id, { amount: 200, method: 'CASH', reason: 'Overpaid by mistake' });
    await reversePayment(admin(), pay.id, 'Wrong student');
    const rest = await recordRefund(admin(), pay.id, { amount: 800, method: 'CASH', reason: 'Returned to the parent' });
    expect(rest.remaining).toBe(0);

    const { rows } = await ledger.ledgerRows(I, { from: '2026-01-01', to: '2099-12-31' });
    const mine = rows.filter((r) => r.source.startsWith('FEE_') && r.party === `${kid.firstName} ${kid.lastName}`);
    expect(mine.length).toBeGreaterThanOrEqual(3);
    const cashIn = mine.filter((r) => r.direction === 'IN').reduce((s, r) => s + r.amount, 0);
    const cashOut = mine.filter((r) => r.direction === 'OUT').reduce((s, r) => s + r.amount, 0);
    expect(cashIn).toBe(100_000); // ৳1000 in paisa
    expect(cashOut).toBe(100_000); // ৳200 + ৳800 really went back
  });

  // ── 7. TrxID approval vs. the ledger lock ─────────────────────────────────
  describe('7: approving a TrxID never writes into a locked ledger month', () => {
    const sub = async (paidAt: Date, trxId: string) => {
      const kid = await makeStudent(p);
      const inv = await makeInvoice(p, kid.id, 500);
      return prisma.studentFeeSubmission.create({
        data: { institutionId: I, invoiceId: inv.id, studentId: kid.id, provider: 'NAGAD', senderNumber: '01811111111', trxId, trxKey: trxId, amount: 500, paidAt, submittedById: adminId },
      });
    };
    beforeAll(async () => {
      await prisma.ledgerSettings.upsert({ where: { institutionId: I }, create: { institutionId: I, lockBeforeDate: new Date('2026-12-01T00:00:00Z') }, update: { lockBeforeDate: new Date('2026-12-01T00:00:00Z') } });
    });
    afterAll(async () => {
      await prisma.ledgerSettings.update({ where: { institutionId: I }, data: { lockBeforeDate: null } });
    });

    it('a parent date before the lock is recorded at approval time (the parent date kept in the note)', async () => {
      const s = await sub(new Date('2026-11-15T06:00:00Z'), 'NG7LOCK01');
      const before = Date.now();
      const r = await approveSubmission(I, s.id, adminId);
      const pay = await prisma.payment.findUniqueOrThrow({ where: { id: r.paymentId } });
      expect(pay.paidAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
      expect(pay.notes).toContain('2026-11-15');
    });

    it('a parent date on/after the lock is kept', async () => {
      const s = await sub(new Date('2026-12-05T06:00:00Z'), 'NG7LOCK02');
      const r = await approveSubmission(I, s.id, adminId);
      const pay = await prisma.payment.findUniqueOrThrow({ where: { id: r.paymentId } });
      expect(pay.paidAt.toISOString()).toBe('2026-12-05T06:00:00.000Z');
    });
  });

  // ── 8. Payroll paid by bank lands in Bank ─────────────────────────────────
  it('8: a payroll paid by BANK is booked to the Bank account, not Cash', async () => {
    const staff = await prisma.staffProfile.create({ data: { institutionId: I, userId: p.fx.usersByRole.LIBRARIAN.userId, baseSalary: 900 } });
    const pr = await prisma.payrollRecord.create({
      data: { institutionId: I, staffId: staff.id, payPeriod: 'November 2026', baseSalary: 900, netAmount: 900, status: 'PAID', paidAt: new Date('2026-11-28T06:00:00Z'), paymentMethod: 'BANK' },
    });
    const { rows, c } = await ledger.ledgerRows(I, { from: '2026-11-01', to: '2026-11-30' });
    const row = rows.find((r) => r.source === 'PAYROLL' && r.sourceId === pr.id)!;
    expect(row).toBeDefined();
    const acc = c.accounts.find((a) => a.id === row.accountId)!;
    expect(acc.type).toBe('BANK');
  });

  // ── 9 + 14. Payroll create / pay races ────────────────────────────────────
  describe('9/14: payroll', () => {
    let staffId: string;
    beforeAll(async () => {
      staffId = (await prisma.staffProfile.create({ data: { institutionId: I, userId: p.fx.usersByRole.TRANSPORT_OFFICER.userId, baseSalary: 1200 } })).id;
    });

    it('9: three "process payroll" clicks at once for one staff + month create one record', async () => {
      const results = await Promise.allSettled([1, 2, 3].map(() => processPayroll(I, { staffId, payPeriod: 'January 2027', allowances: 0, deductions: 0 })));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected').map(statusOf)).toEqual([409, 409]);
      expect(await prisma.payrollRecord.count({ where: { institutionId: I, staffId, payPeriod: 'January 2027' } })).toBe(1);
    });

    it('14: two "mark paid" clicks at once: one wins, the other 409, paid date unchanged', async () => {
      const rec = await prisma.payrollRecord.findFirstOrThrow({ where: { institutionId: I, staffId, payPeriod: 'January 2027' } });
      const results = await Promise.allSettled([payPayroll(I, rec.id, { paymentMethod: 'CASH' }), payPayroll(I, rec.id, { paymentMethod: 'BANK' })]);
      expect(results.map(statusOf).sort()).toEqual([200, 409]);
      const paid = await prisma.payrollRecord.findUniqueOrThrow({ where: { id: rec.id } });
      await sleep(20);
      await expect(payPayroll(I, rec.id, { paymentMethod: 'BANK' })).rejects.toMatchObject({ statusCode: 409 });
      const again = await prisma.payrollRecord.findUniqueOrThrow({ where: { id: rec.id } });
      expect(again.paidAt?.toISOString()).toBe(paid.paidAt?.toISOString());
      expect(again.paymentMethod).toBe(paid.paymentMethod);
    });
  });

  // ── 10 / 11 / 15. Tutor payouts ───────────────────────────────────────────
  describe('10/11/15: tutor payouts', () => {
    const tctx = () => ({ institutionId: I, userId: adminId, role: 'ADMIN' });
    let batchId: string;
    let payoutId: string;
    const teacher = () => p.fx.usersByRole.TEACHER.userId;
    beforeAll(async () => {
      batchId = (await prisma.coachingBatch.create({ data: { institutionId: I, name: 'MF batch', course: 'Maths', teacherId: teacher(), tutorPayType: 'PER_SESSION', tutorPayRate: 400 } })).id;
    });

    it('10: a session approved after Generate makes Approve refuse (409) until the payout is rebuilt', async () => {
      await tutor.createSession(tctx(), { batchId, date: '2027-03-02', startTime: '10:00', endTime: '11:00', tutorUserId: teacher(), topic: null, note: null });
      await tutor.generatePayouts(tctx(), '2027-03');
      const row = await prisma.tutorPayout.findFirstOrThrow({ where: { institutionId: I, month: '2027-03' } });
      payoutId = row.id;
      expect(Number(row.total)).toBe(400);
      // Another approved session lands after Generate.
      await tutor.createSession(tctx(), { batchId, date: '2027-03-09', startTime: '10:00', endTime: '11:00', tutorUserId: teacher(), topic: null, note: null });
      await expect(tutor.approvePayout(tctx(), payoutId)).rejects.toMatchObject({ statusCode: 409 });
      expect((await prisma.tutorPayout.findUniqueOrThrow({ where: { id: payoutId } })).status).toBe('DRAFT');
      await tutor.regeneratePayout(tctx(), payoutId);
      const ok = await tutor.approvePayout(tctx(), payoutId);
      expect(ok).toMatchObject({ status: 'APPROVED', total: 800 });
    });

    it('11: paying before the ledger was ever opened still books the expense', async () => {
      // The school has never opened the ledger: no accounts yet.
      await prisma.ledgerEntry.deleteMany({ where: { institutionId: I } });
      await prisma.ledgerSettings.deleteMany({ where: { institutionId: I } });
      await prisma.ledgerAccount.deleteMany({ where: { institutionId: I } });
      expect(await prisma.ledgerAccount.count({ where: { institutionId: I } })).toBe(0);
      const paid = await tutor.payPayout(tctx(), payoutId, { method: 'CASH', paidAt: '2027-04-02', reference: null });
      expect(paid.status).toBe('PAID');
      expect(paid.ledgerEntryId).toBeTruthy();
      const e = await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: paid.ledgerEntryId! } });
      expect(Number(e.amount)).toBe(800);
    });

    it('15: the "Tutor pay" ledger entry cannot be edited or deleted (409)', async () => {
      const p2 = await prisma.tutorPayout.findUniqueOrThrow({ where: { id: payoutId } });
      const entryId = p2.ledgerEntryId!;
      await expect(ledger.updateEntry(admin(), entryId, { amount: 1 })).rejects.toMatchObject({ statusCode: 409 });
      await expect(ledger.deleteEntry(admin(), entryId)).rejects.toMatchObject({ statusCode: 409 });
      const e = await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: entryId } });
      expect(Number(e.amount)).toBe(800);
      expect(e.deletedAt).toBeNull();
    });

    it('15b: a PENDING "Tutor pay" entry cannot be rejected either (409)', async () => {
      const p2 = await prisma.tutorPayout.findUniqueOrThrow({ where: { id: payoutId } });
      const entryId = p2.ledgerEntryId!;
      await prisma.ledgerEntry.update({ where: { id: entryId }, data: { status: 'PENDING' } });
      await expect(ledger.rejectEntry(admin(), entryId, 'no')).rejects.toMatchObject({ statusCode: 409 });
      expect((await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: entryId } })).status).toBe('PENDING');
    });
  });

  // review follow-up: same staff + month typed with stray spaces is still one payroll
  it('9b: "April 2027" and " April 2027 " at once create one payroll record', async () => {
    const staff = await prisma.staffProfile.findFirstOrThrow({ where: { institutionId: I, userId: p.fx.usersByRole.TRANSPORT_OFFICER.userId } });
    await Promise.allSettled(['April 2027', ' April 2027 '].map((pp) => processPayroll(I, { staffId: staff.id, payPeriod: pp, allowances: 0, deductions: 0 })));
    expect(await prisma.payrollRecord.count({ where: { institutionId: I, staffId: staff.id, payPeriod: { contains: 'April 2027' } } })).toBe(1);
  });

  // review follow-up: the per-invoice offline endpoint takes only Cash / Bank (wallet TrxIDs go through the checked paths)
  it('3b: the offline payment endpoint refuses bKash with 422', async () => {
    const res = await request(app)
      .post('/api/v1/fees/invoices/00000000-0000-0000-0000-000000000000/payments/offline')
      .set({ Authorization: `Bearer ${p.fx.usersByRole.ADMIN.token}` })
      .send({ amount: 100, method: 'BKASH', transactionRef: 'ABC123XYZ9' });
    expect(res.status).toBe(422);
  });

  // ── 12. Invoice line discount above its amount ────────────────────────────
  it('12: an invoice line with discount above its amount is refused with 422', async () => {
    const res = await request(app)
      .post('/api/v1/fees/invoices')
      .set({ Authorization: `Bearer ${p.fx.usersByRole.ADMIN.token}` })
      .send({
        studentId: p.fx.studentId,
        dueDate: new Date('2027-02-01T00:00:00Z').toISOString(),
        items: [
          { feeCategoryId: p.tuitionId, description: 'Tuition', amount: 1000, discount: 0 },
          { feeCategoryId: p.transportId, description: 'Transport', amount: 100, discount: 400 },
        ],
      });
    expect(res.status).toBe(422);
  });

  // ── 13. Ledger approve only from PENDING ──────────────────────────────────
  it('13: approve works only on a PENDING entry; a rejected or approved one gets 409', async () => {
    await ledger.ensureSetup(I);
    const acc = await prisma.ledgerAccount.findFirstOrThrow({ where: { institutionId: I, type: 'CASH' } });
    const cat = await prisma.ledgerCategory.findFirstOrThrow({ where: { institutionId: I, type: 'EXPENSE' } });
    const mk = (status: 'PENDING' | 'REJECTED') =>
      prisma.ledgerEntry.create({ data: { institutionId: I, kind: 'EXPENSE', status, date: new Date('2027-05-01T00:00:00Z'), amount: new Prisma.Decimal(50), accountId: acc.id, categoryId: cat.id, createdById: adminId } });
    const rejected = await mk('REJECTED');
    await expect(ledger.approveEntry(admin(), rejected.id)).rejects.toMatchObject({ statusCode: 409 });
    expect((await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: rejected.id } })).status).toBe('REJECTED');
    const pending = await mk('PENDING');
    await expect(ledger.approveEntry(admin(), pending.id)).resolves.toMatchObject({ status: 'APPROVED' });
    await expect(ledger.approveEntry(admin(), pending.id)).rejects.toMatchObject({ statusCode: 409 });
    // review follow-up: reject of an already-approved entry is a 409 and leaves it approved
    await expect(ledger.rejectEntry(admin(), pending.id, 'late')).rejects.toMatchObject({ statusCode: 409 });
    expect((await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe('APPROVED');
  });
});
