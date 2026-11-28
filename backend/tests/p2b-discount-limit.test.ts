// P2b — counter discount limit (FIXED / PERCENT / ADMIN bypass) and the
// admin-approval flow, against a real Postgres (row locks are under test).
jest.mock('../src/modules/notifications/notifications.service', () => ({
  __esModule: true,
  notifySafe: jest.fn(),
  notify: jest.fn(),
  buildDedupeKey: (...p: string[]) => p.join(':'),
}));

import { collect } from '../src/modules/fees/student-fees/studentFees.counter';
import { getSettings, updateSettings } from '../src/modules/fees/student-fees/studentFees.settings';
import {
  approveDiscountRequest,
  createDiscountRequests,
  listDiscountRequests,
  rejectDiscountRequest,
} from '../src/modules/fees/student-fees/studentFees.discountRequests';
import { CollectDto } from '../src/modules/fees/student-fees/studentFees.dto';
import { prisma, disconnectFixtures } from './helpers/fixtures';
import { makeInvoice, makeStudent, p2Cleanup, p2Setup, type P2Fixture } from './helpers/p2-fees-fixtures';

jest.setTimeout(180000);

describe('P2b counter discount limit', () => {
  let p: P2Fixture;

  beforeAll(async () => {
    p = await p2Setup(`p2b-disc-${Date.now()}`);
  }, 120000);

  afterAll(async () => {
    await prisma.feeDiscountRequest.deleteMany({ where: { institutionId: p.fx.institutionId } });
    await p2Cleanup(p);
    await disconnectFixtures();
  }, 120000);

  const withDiscount = (studentId: string, invoiceId: string, pay: number, discount: number) =>
    CollectDto.parse({ studentId, allocations: pay > 0 ? [{ invoiceId, amount: pay }] : undefined, discounts: [{ invoiceId, amount: discount }], discountReason: 'Hardship', method: 'CASH' });

  it('default is OFF: no cap, as before', async () => {
    const s = await getSettings(p.fx.institutionId);
    expect(s.discountLimitMode).toBe('NONE');
    const kid = (await makeStudent(p)).id;
    const inv = await makeInvoice(p, kid, 1000);
    const res = await collect(p.accountant, withDiscount(kid, inv.id, 100, 900));
    expect(res.discountTotal).toBe(900);
  });

  it('settings validation: a limit needs a value; percent ≤ 100', async () => {
    await expect(updateSettings(p.admin, { discountLimitMode: 'FIXED', discountLimitValue: null })).rejects.toThrow(/Enter the discount limit/);
    await expect(updateSettings(p.admin, { discountLimitMode: 'PERCENT', discountLimitValue: 120 })).rejects.toThrow(/100%/);
  });

  it('FIXED: an accountant above ৳200 is refused with a clear message; within the limit works; ADMIN bypasses', async () => {
    await updateSettings(p.admin, { discountLimitMode: 'FIXED', discountLimitValue: 200, discountRequireApproval: false });
    const kid = (await makeStudent(p)).id;
    const inv = await makeInvoice(p, kid, 1000);

    const err = await collect(p.accountant, withDiscount(kid, inv.id, 100, 250)).catch((e) => e);
    expect(err.statusCode).toBe(422);
    expect(err.message).toMatch(/above your limit \(max ৳200/);
    expect(err.message).toMatch(/Ask an admin/);
    expect(err.errors.code).toBe('DISCOUNT_ABOVE_LIMIT');
    // Nothing was written.
    const untouched = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(Number(untouched.totalAmount)).toBe(1000);
    expect(await prisma.payment.count({ where: { invoiceId: inv.id } })).toBe(0);

    const ok = await collect(p.accountant, withDiscount(kid, inv.id, 100, 200));
    expect(ok.discountTotal).toBe(200);

    const inv2 = await makeInvoice(p, kid, 1000);
    const admin = await collect(p.admin, withDiscount(kid, inv2.id, 0, 600));
    expect(admin.discountTotal).toBe(600);
  });

  it('PERCENT: 10% of the invoice due', async () => {
    await updateSettings(p.admin, { discountLimitMode: 'PERCENT', discountLimitValue: 10 });
    const kid = (await makeStudent(p)).id;
    const inv = await makeInvoice(p, kid, 1500);
    await expect(collect(p.accountant, withDiscount(kid, inv.id, 0, 150.01))).rejects.toThrow(/max ৳150/);
    const ok = await collect(p.accountant, withDiscount(kid, inv.id, 0, 150));
    expect(ok.discountTotal).toBe(150);
    // The cap follows the CURRENT due (1350 now → max 135).
    await expect(collect(p.accountant, withDiscount(kid, inv.id, 0, 136))).rejects.toThrow(/max ৳135/);
  });

  describe('admin approval', () => {
    let kid: string;
    let invId: string;

    beforeAll(async () => {
      await updateSettings(p.admin, { discountLimitMode: 'FIXED', discountLimitValue: 100, discountRequireApproval: true });
      kid = (await makeStudent(p)).id;
      invId = (await makeInvoice(p, kid, 1000)).id;
    });

    it('collect tells the cashier to send it for approval; the request is saved PENDING', async () => {
      const err = await collect(p.accountant, withDiscount(kid, invId, 100, 300)).catch((e) => e);
      expect(err.errors.code).toBe('DISCOUNT_APPROVAL_REQUIRED');
      expect(err.message).toMatch(/Send it to an admin for approval/);

      const r = await createDiscountRequests(p.accountant, { studentId: kid, discounts: [{ invoiceId: invId, amount: 300 }], reason: 'Orphan, father passed away' });
      expect(r.created).toBe(1);
      const list = await listDiscountRequests(p.fx.institutionId, 'PENDING');
      const row = list.find((x) => x.id === r.ids[0])!;
      expect(row).toMatchObject({ status: 'PENDING', amount: 300, invoiceDue: 1000, studentName: expect.any(String), requestedBy: expect.any(String) });
      // Saving a request changes no money.
      expect(Number((await prisma.invoice.findUniqueOrThrow({ where: { id: invId } })).totalAmount)).toBe(1000);
      // An admin does not need a request.
      await expect(createDiscountRequests(p.admin, { studentId: kid, discounts: [{ invoiceId: invId, amount: 300 }], reason: 'Admin' })).rejects.toThrow(/No approval is needed/);
      // A request can't exceed the due.
      await expect(createDiscountRequests(p.accountant, { studentId: kid, discounts: [{ invoiceId: invId, amount: 5000 }], reason: 'Too much' })).rejects.toThrow(/more than the invoice due/);
    });

    it('approve applies the discount atomically once (concurrent approvals → one), audit-logged', async () => {
      const [req] = await listDiscountRequests(p.fx.institutionId, 'PENDING');
      const both = await Promise.allSettled([approveDiscountRequest(p.admin, req.id, 'ok'), approveDiscountRequest(p.admin, req.id, 'ok again')]);
      expect(both.filter((b) => b.status === 'fulfilled')).toHaveLength(1);

      const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: invId }, include: { items: true } });
      expect(Number(inv.totalAmount)).toBe(700);
      expect(Number(inv.dueAmount)).toBe(700);
      expect(Number(inv.items[0].discount)).toBe(300);
      expect(await prisma.feeAdjustment.count({ where: { invoiceId: invId, kind: 'COUNTER_DISCOUNT' } })).toBe(1);
      const saved = await prisma.feeDiscountRequest.findUniqueOrThrow({ where: { id: req.id } });
      expect(saved.status).toBe('APPROVED');
      expect(Number(saved.appliedAmount)).toBe(300);
      expect(saved.decidedByUserId).toBe(p.admin.userId);
      expect(await prisma.auditLog.count({ where: { institutionId: p.fx.institutionId, resource: 'FeeDiscountRequest', resourceId: req.id } })).toBeGreaterThanOrEqual(2);
      await expect(rejectDiscountRequest(p.admin, req.id)).rejects.toThrow(/already decided/);
    });

    it('reject changes nothing; approving a request whose invoice was paid meanwhile rolls back', async () => {
      const r1 = await createDiscountRequests(p.accountant, { studentId: kid, discounts: [{ invoiceId: invId, amount: 200 }], reason: 'Second ask' });
      await rejectDiscountRequest(p.admin, r1.ids[0], 'Not this time');
      expect(Number((await prisma.invoice.findUniqueOrThrow({ where: { id: invId } })).totalAmount)).toBe(700);
      expect((await prisma.feeDiscountRequest.findUniqueOrThrow({ where: { id: r1.ids[0] } })).status).toBe('REJECTED');

      const r2 = await createDiscountRequests(p.accountant, { studentId: kid, discounts: [{ invoiceId: invId, amount: 200 }], reason: 'Third ask' });
      await collect(p.accountant, CollectDto.parse({ studentId: kid, amount: 700, method: 'CASH' }));
      await expect(approveDiscountRequest(p.admin, r2.ids[0])).rejects.toThrow(/unpaid invoice/);
      expect((await prisma.feeDiscountRequest.findUniqueOrThrow({ where: { id: r2.ids[0] } })).status).toBe('PENDING');
    });

    it('tenant isolation: another school cannot see or approve', async () => {
      const other = await p2Setup(`p2b-disc-other-${Date.now()}`);
      try {
        const [req] = await listDiscountRequests(p.fx.institutionId, 'PENDING');
        expect(await listDiscountRequests(other.fx.institutionId, 'ALL')).toHaveLength(0);
        await expect(approveDiscountRequest(other.admin, req.id)).rejects.toThrow(/not found/);
      } finally {
        await p2Cleanup(other);
      }
    });
  });
});
