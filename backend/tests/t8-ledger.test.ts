// =============================================================================
// T8 general ledger — API + DB on a real Postgres (sms_track_t8). Run with:
//   DATABASE_URL=…/sms_track_t8 npx jest --runInBand tests/t8-ledger.test.ts
// Covers aggregation across every source table (incl. reversals, refunds,
// failed/cancelled/demo rows), balances, transfers, opening balance, lock,
// expense approval, soft delete + audit, roles, tenant isolation and exports.
// No SMS / email is sent.
// =============================================================================
jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import ExcelJS from 'exceljs';
import request from 'supertest';
import app from '../src/app';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, type InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180_000);

type Role = keyof InstitutionFixture['usersByRole'];

describe('T8 general ledger', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  const acc: Record<string, string> = {};
  const cat: Record<string, string> = {};
  let expenseId: string;
  let transferId: string;

  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const get = (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).get(`/api/v1/ledger${path}`).set(auth(f, role));
  const post = (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).post(`/api/v1/ledger${path}`).set(auth(f, role)).send(body);
  const put = (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).put(`/api/v1/ledger${path}`).set(auth(f, role)).send(body);
  const del = (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).delete(`/api/v1/ledger${path}`).set(auth(f, role));
  const binary = (res: any, cb: (err: Error | null, body: Buffer) => void) => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  };

  beforeAll(async () => {
    a = await createTestInstitution('t8-a');
    b = await createTestInstitution('t8-b');
    const I = a.institutionId;
    const admin = a.usersByRole.ADMIN.userId;
    const fee = await prisma.feeCategory.create({ data: { institutionId: I, name: 'Tuition', amount: 1000, frequency: 'MONTHLY' } });
    const inv = await prisma.invoice.create({
      data: { institutionId: I, studentId: a.studentId, invoiceNo: `T8-${a.slug}`.slice(0, 60), totalAmount: 5000, paidAmount: 1500, dueAmount: 3500, dueDate: new Date('2026-03-10T00:00:00Z'), status: 'PARTIAL', items: { create: [{ feeCategoryId: fee.id, description: 'Fee', amount: 5000, netAmount: 5000 }] } },
    });
    const pay = (amount: number, method: string, paidAt: string, status = 'COMPLETED') =>
      prisma.payment.create({ data: { invoiceId: inv.id, amount, method, paidAt: new Date(paidAt), recordedBy: admin, status } });
    await pay(1000, 'CASH', '2026-03-05T04:00:00Z');
    await pay(500, 'BKASH_PERSONAL', '2026-03-06T04:00:00Z');
    const reversed = await pay(300, 'CASH', '2026-03-07T04:00:00Z', 'REVERSED');
    await prisma.paymentReversal.create({ data: { institutionId: I, paymentId: reversed.id, invoiceId: inv.id, studentId: a.studentId, amount: 300, appliedAmount: 300, reason: 'Wrong student', reversedByUserId: admin, createdAt: new Date('2026-03-10T04:00:00Z') } });
    await pay(200, 'CASH', '2026-03-08T04:00:00Z', 'FAILED'); // excluded
    await pay(250, 'CASH', '2026-03-08T04:00:00Z', 'REFUNDED'); // legacy, no reversal record → excluded
    const demo = await pay(700, 'SSLCOMMERZ', '2026-03-09T04:00:00Z');
    await prisma.feePaymentTransaction.create({ data: { institutionId: I, invoiceId: inv.id, gateway: 'SSLCOMMERZ', amount: 700, status: 'SUCCESS', gatewayTransactionId: `T8DEMO-${a.slug}`.slice(0, 60), paymentId: demo.id, isDemo: true } });
    await pay(10, 'CASH', '2026-03-31T19:00:00Z'); // 1 April in Dhaka
    await prisma.feeRefund.create({ data: { institutionId: I, studentId: a.studentId, invoiceId: inv.id, source: 'OVERPAYMENT', amount: 50, method: 'CASH', reason: 'Overpaid', recordedByUserId: admin, createdAt: new Date('2026-03-08T05:00:00Z') } });
    await prisma.feeRefund.create({ data: { institutionId: I, studentId: a.studentId, invoiceId: inv.id, paymentId: reversed.id, source: 'REVERSAL', amount: 300, method: 'CASH', reason: 'Returned', recordedByUserId: admin, createdAt: new Date('2026-03-11T05:00:00Z') } });

    const fund = await prisma.donationFund.create({ data: { institutionId: I, name: 'General', type: 'GENERAL' } });
    const don = (ref: string, amount: number, method: 'CASH' | 'BANK', status: 'PAID' | 'REFUNDED' | 'PENDING', paidAt: string | null, extra: object = {}) =>
      prisma.donation.create({ data: { institutionId: I, fundId: fund.id, reference: `${ref}-${a.slug}`.slice(0, 60), amount, method, status, paidAt: paidAt ? new Date(paidAt) : null, donorName: 'Donor', ...extra } });
    await don('D1', 400, 'CASH', 'PAID', '2026-03-09T04:00:00Z');
    await don('D2', 250, 'BANK', 'REFUNDED', '2026-03-02T04:00:00Z', { refundedAt: new Date('2026-03-12T04:00:00Z') });
    await don('D3', 999, 'CASH', 'PENDING', null);
    await don('D4', 888, 'CASH', 'PAID', '2026-03-09T04:00:00Z', { isDemo: true });
    await prisma.donationDisbursement.create({ data: { institutionId: I, fundId: fund.id, amount: 100, paidTo: 'Needy family', date: new Date('2026-03-15T00:00:00Z') } });

    const staff = await prisma.staffProfile.create({ data: { institutionId: I, userId: a.usersByRole.TEACHER.userId, baseSalary: 600 } });
    await prisma.payrollRecord.create({ data: { institutionId: I, staffId: staff.id, payPeriod: 'March 2026', baseSalary: 600, netAmount: 600, status: 'PAID', paidAt: new Date('2026-03-20T04:00:00Z') } });
    await prisma.payrollRecord.create({ data: { institutionId: I, staffId: staff.id, payPeriod: 'April 2026', baseSalary: 600, netAmount: 600, status: 'UNPAID' } });

    await prisma.smsCreditPurchase.create({ data: { institutionId: I, units: 1000, amount: 150, method: 'BKASH', status: 'SUCCESS', paidAt: new Date('2026-03-21T04:00:00Z') } });
    await prisma.smsCreditPurchase.create({ data: { institutionId: I, units: 1000, amount: 150, method: 'BKASH', status: 'FAILED' } });
    await prisma.purchaseRecord.create({ data: { institutionId: I, vendor: 'Stationery shop', date: new Date('2026-03-22T00:00:00Z'), totalAmount: 80, items: [], createdByUserId: admin } });

    // School B has its own money that must never leak into A.
    const invB = await prisma.invoice.create({ data: { institutionId: b.institutionId, studentId: b.studentId, invoiceNo: `T8B-${b.slug}`.slice(0, 60), totalAmount: 9999, paidAmount: 9999, dueAmount: 0, dueDate: new Date('2026-03-10T00:00:00Z'), status: 'PAID' } });
    await prisma.payment.create({ data: { invoiceId: invB.id, amount: 9999, method: 'CASH', paidAt: new Date('2026-03-05T04:00:00Z'), recordedBy: b.usersByRole.ADMIN.userId } });
  });

  afterAll(async () => {
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.ledgerEntry.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.payrollRecord.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.staffProfile.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.purchaseRecord.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.donationDisbursement.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.donation.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.donationFund.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.feeRefund.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.feePaymentTransaction.deleteMany({ where: { institutionId: f.institutionId } });
      await new Promise((r) => setTimeout(r, 300)); // let async audit writes land
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  test('roles: teacher, guardian and student are refused', async () => {
    for (const role of ['TEACHER', 'GUARDIAN', 'STUDENT', 'LIBRARIAN'] as Role[]) {
      expect((await get(a, '/summary', role)).status).toBe(403);
    }
    expect((await get(a, '/summary', 'ACCOUNTANT')).status).toBe(200);
  });

  test('first use seeds default accounts and categories', async () => {
    const res = await get(a, '/accounts');
    expect(res.status).toBe(200);
    for (const x of res.body.data) acc[x.name] = x.id;
    expect(Object.keys(acc)).toEqual(expect.arrayContaining(['Cash', 'Bank', 'bKash', 'Nagad', 'Online gateway']));
    const cats = await get(a, '/categories');
    for (const c of cats.body.data.categories) cat[c.name] = c.id;
    expect(cat['Electricity']).toBeTruthy();
    expect(cat['Other income']).toBeTruthy();
    // A payment method can only go to one account.
    const dup = await post(a, '/accounts', { name: 'Petty cash', type: 'CASH', methods: ['cash'] });
    expect(dup.status).toBe(409);
  });

  test('opening balance + manual income, expense and transfer', async () => {
    expect((await put(a, `/accounts/${acc.Cash}`, { openingBalance: 5000, openingDate: '2026-03-01' })).status).toBe(200);
    const e = await post(a, '/entries', { kind: 'EXPENSE', date: '2026-03-25', amount: 120, accountId: acc.Cash, categoryId: cat.Electricity, party: 'DESCO', attachmentUrl: 'https://example.com/bill.pdf' });
    expect(e.status).toBe(201);
    expect(e.body.data.status).toBe('APPROVED');
    expenseId = e.body.data.id;
    expect((await post(a, '/entries', { kind: 'INCOME', date: '2026-03-25', amount: 90, accountId: acc.Bank, categoryId: cat['Other income'] })).status).toBe(201);
    const t = await post(a, '/entries', { kind: 'TRANSFER', date: '2026-03-26', amount: 1000, accountId: acc.Cash, toAccountId: acc.Bank, note: 'Deposited' });
    expect(t.status).toBe(201);
    transferId = t.body.data.id;
    // Validation: wrong category type, same account transfer, foreign/unknown account.
    expect((await post(a, '/entries', { kind: 'INCOME', date: '2026-03-25', amount: 5, accountId: acc.Cash, categoryId: cat.Electricity })).status).toBe(400);
    expect((await post(a, '/entries', { kind: 'TRANSFER', date: '2026-03-25', amount: 5, accountId: acc.Cash, toAccountId: acc.Cash })).status).toBe(422);
    expect((await post(a, '/entries', { kind: 'EXPENSE', date: '2026-03-25', amount: 0, accountId: acc.Cash, categoryId: cat.Electricity })).status).toBe(422);
  });

  test('income vs expense for March aggregates every source correctly', async () => {
    const res = await get(a, '/reports/income-expense?from=2026-03-01&to=2026-03-31');
    expect(res.status).toBe(200);
    const d = res.body.data;
    const inc = Object.fromEntries(d.income.map((c: any) => [c.key, c.total]));
    const exp = Object.fromEntries(d.expense.map((c: any) => [c.key, c.total]));
    // fees: 1000 + 500 + 300 (reversed later) − 300 reversal − 50 overpayment refund; the
    // FAILED, legacy REFUNDED, demo and 1-April payments are not March income.
    expect(inc['sys:fees']).toBe(1450);
    expect(inc['sys:donations']).toBe(400); // 400 + 250 − 250 refunded; pending/demo excluded
    expect(inc[cat['Other income']]).toBe(90);
    expect(exp).toEqual({ 'sys:salaries': 600, 'sys:sms': 150, [cat.Electricity]: 120, 'sys:fund-payouts': 100, 'sys:purchases': 80 });
    expect(d.totalIncome).toBe(1940);
    expect(d.totalExpense).toBe(1050);
    expect(d.net).toBe(890);
    // April gets the late-night payment (Asia/Dhaka day).
    const apr = await get(a, '/reports/income-expense?from=2026-04-01&to=2026-04-30');
    expect(apr.body.data.totalIncome).toBe(10);
  });

  test('cash book, account statement and balances with transfers', async () => {
    const cb = await get(a, `/reports/cash-book?from=2026-03-05&to=2026-03-31&accountId=${acc.Cash}`);
    expect(cb.status).toBe(200);
    expect(cb.body.data.opening).toBe(5000);
    // 5000 + 1000 + 300 − 300 − 50 + 400 − 100 − 600 − 80 − 120 − 1000
    expect(cb.body.data.closing).toBe(4450);
    const first = cb.body.data.days[0];
    expect(first).toMatchObject({ date: '2026-03-05', opening: 5000, receipts: 1000, payments: 0, closing: 6000 });
    // Range starting before the opening date shows the opening as a line.
    const early = await get(a, `/reports/cash-book?from=2026-02-01&to=2026-03-31&accountId=${acc.Cash}`);
    expect(early.body.data.opening).toBe(0);
    expect(early.body.data.days[0].lines[0]).toMatchObject({ source: 'OPENING', in: 5000 });
    expect(early.body.data.closing).toBe(4450);

    const bank = await get(a, `/reports/account-statement?from=2026-03-01&to=2026-03-31&accountId=${acc.Bank}`);
    expect(bank.status).toBe(200);
    expect(bank.body.data.closing).toBe(1090); // +250 −250 donation refund, +90, +1000 transfer
    const bkash = await get(a, `/reports/account-statement?from=2026-03-01&to=2026-03-31&accountId=${acc.bKash}`);
    expect(bkash.body.data.closing).toBe(350); // BKASH_PERSONAL fee 500 − SMS pack 150
    expect((await get(a, '/reports/account-statement?from=2026-03-01&to=2026-03-31')).status).toBe(400);

    const day = await get(a, '/reports/day-book?from=2026-03-26&to=2026-03-26');
    expect(day.body.data.items.filter((r: any) => r.source === 'TRANSFER')).toHaveLength(2);
    expect(day.body.data.totalIn).toBe(1000);
    expect(day.body.data.totalOut).toBe(1000);
  });

  test('lock: non-admins cannot add or change entries before the lock date', async () => {
    expect((await put(a, '/settings', { lockBeforeDate: '2026-03-24' }, 'ACCOUNTANT')).status).toBe(403);
    expect((await put(a, '/settings', { lockBeforeDate: '2026-03-24' })).status).toBe(200);
    expect((await post(a, '/entries', { kind: 'EXPENSE', date: '2026-03-20', amount: 10, accountId: acc.Cash, categoryId: cat.Electricity }, 'ACCOUNTANT')).status).toBe(403);
    expect((await put(a, `/entries/${expenseId}`, { date: '2026-03-23' }, 'ACCOUNTANT')).status).toBe(403);
    const edited = await put(a, `/entries/${expenseId}`, { amount: 125 }, 'ACCOUNTANT'); // 25th is open
    expect(edited.status).toBe(200);
    expect(edited.body.data.party).toBe('DESCO'); // untouched fields are kept
    const adminEarly = await post(a, '/entries', { kind: 'EXPENSE', date: '2026-03-20', amount: 10, accountId: acc.Cash, categoryId: cat.Electricity });
    expect(adminEarly.status).toBe(201);
    expect((await del(a, `/entries/${adminEarly.body.data.id}`, 'ACCOUNTANT')).status).toBe(403);
    expect((await del(a, `/entries/${adminEarly.body.data.id}`)).status).toBe(200);
    expect((await put(a, '/settings', { lockBeforeDate: null })).status).toBe(200);
  });

  test('expense approval: accountant expenses wait for an admin', async () => {
    await put(a, '/settings', { requireExpenseApproval: true });
    const p = await post(a, '/entries', { kind: 'EXPENSE', date: '2026-03-27', amount: 70, accountId: acc.Cash, categoryId: cat.Electricity }, 'ACCOUNTANT');
    expect(p.status).toBe(201);
    expect(p.body.data.status).toBe('PENDING');
    const before = await get(a, '/reports/income-expense?from=2026-03-01&to=2026-03-31');
    expect(before.body.data.totalExpense).toBe(1055); // 1050 + 5 (amount edit 120→125); pending not counted
    expect((await post(a, `/entries/${p.body.data.id}/approve`, {}, 'ACCOUNTANT')).status).toBe(403);
    expect((await get(a, '/summary')).body.data.pendingApprovals).toBe(1);
    expect((await post(a, `/entries/${p.body.data.id}/approve`, {})).status).toBe(200);
    const after = await get(a, '/reports/income-expense?from=2026-03-01&to=2026-03-31');
    expect(after.body.data.totalExpense).toBe(1125);
    await put(a, '/settings', { requireExpenseApproval: false });
  });

  test('soft delete hides an entry, restore brings it back, both audit-logged', async () => {
    expect((await del(a, `/entries/${transferId}`, 'ACCOUNTANT')).status).toBe(200);
    const bank = await get(a, `/reports/account-statement?from=2026-03-01&to=2026-03-31&accountId=${acc.Bank}`);
    expect(bank.body.data.closing).toBe(90);
    const trash = await get(a, '/entries?deleted=true');
    expect(trash.body.data.map((x: any) => x.id)).toContain(transferId);
    expect((await post(a, `/entries/${transferId}/restore`, {}, 'ACCOUNTANT')).status).toBe(200);
    const bank2 = await get(a, `/reports/account-statement?from=2026-03-01&to=2026-03-31&accountId=${acc.Bank}`);
    expect(bank2.body.data.closing).toBe(1090);
    const logs = await prisma.auditLog.findMany({ where: { institutionId: a.institutionId, resource: 'ledger', resourceId: transferId }, select: { action: true } });
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(['LEDGER_ENTRY_CREATE', 'LEDGER_ENTRY_DELETE', 'LEDGER_ENTRY_RESTORE']));
    // An account with entries can't be deleted.
    expect((await del(a, `/accounts/${acc.Bank}`)).status).toBe(409);
  });

  test('tenant isolation', async () => {
    const bSummary = await get(b, '/reports/income-expense?from=2026-03-01&to=2026-03-31');
    expect(bSummary.body.data.totalIncome).toBe(9999);
    expect(bSummary.body.data.totalExpense).toBe(0);
    expect((await get(b, '/entries')).body.data).toHaveLength(0);
    expect((await put(b, `/entries/${expenseId}`, { amount: 1 })).status).toBe(404);
    expect((await del(b, `/entries/${expenseId}`)).status).toBe(404);
    expect((await put(b, `/accounts/${acc.Cash}`, { name: 'Hacked' })).status).toBe(404);
    const bCats = await get(b, '/categories');
    const bElec = bCats.body.data.categories.find((c: any) => c.name === 'Electricity').id;
    expect((await post(b, '/entries', { kind: 'EXPENSE', date: '2026-03-25', amount: 5, accountId: acc.Cash, categoryId: bElec })).status).toBe(400);
    expect((await get(b, `/reports/account-statement?accountId=${acc.Cash}`)).status).toBe(400);
  });

  test('exports: valid xlsx, csv with BOM, pdf', async () => {
    const x = await get(a, `/reports/cash-book?from=2026-03-01&to=2026-03-31&accountId=${acc.Cash}&format=xlsx`).buffer(true).parse(binary);
    expect(x.status).toBe(200);
    expect(x.headers['content-type']).toContain('spreadsheetml');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.body as any);
    expect(wb.worksheets.length).toBe(2);
    const values = wb.worksheets[0].getSheetValues().flat().map(String);
    expect(values.some((v) => v.includes('Cash book'))).toBe(true);

    const ie = await get(a, '/reports/income-expense?from=2026-03-01&to=2026-03-31&format=xlsx&lang=bn').buffer(true).parse(binary);
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(ie.body as any);
    expect(wb2.worksheets.map((w) => w.name)).toEqual(['আয়', 'ব্যয়', expect.any(String)]);

    const csv = await get(a, '/reports/day-book?from=2026-03-01&to=2026-03-31&format=csv').buffer(true).parse(binary);
    expect(csv.status).toBe(200);
    const text = (csv.body as Buffer).toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain('DESCO');

    const pdf = await get(a, `/reports/account-statement?from=2026-03-01&to=2026-03-31&accountId=${acc.Bank}&format=pdf&lang=bn`).buffer(true).parse(binary);
    expect(pdf.status).toBe(200);
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  test('dashboard summary: this month and balances', async () => {
    const s = await get(a, '/summary', 'ACCOUNTANT');
    expect(s.status).toBe(200);
    expect(s.body.data.thisMonth).toEqual(expect.objectContaining({ income: expect.any(Number), expense: expect.any(Number), net: expect.any(Number) }));
    const cash = s.body.data.balances.find((x: any) => x.id === acc.Cash);
    // 4450 − 5 (edit) − 70 (approved) + 10 (1 April payment)
    expect(cash.balance).toBe(4385);
  });
});
