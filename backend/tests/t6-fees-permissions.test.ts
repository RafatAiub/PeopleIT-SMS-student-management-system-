import request from 'supertest';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { SYSTEM_DEFAULTS, type Rights } from '../src/modules/permissions/permissions.catalog';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// T6 × the P1–P5 features: student fees (counter, discounts, refunds,
// reversals), fee dues/reports/restrictions, print designs, SMS credits and
// the school side of platform billing. Grid rights narrow today's role checks;
// a right beyond a role's default opens the ADMIN routes of that feature only.
// Also: P4 dues (raw SQL) follow the caller's branch limit. Real Postgres.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];
const FAKE_ID = 'ckt6doesnotexist000000000';

describe('T6 permissions on fees, dues, print designs, SMS credits and billing', () => {
  let a: InstitutionFixture;
  let X: string;
  let Y: string;
  let sx: string;
  let sy: string;
  let invX: string;
  let roleId: string;
  let seq = 0;
  const auth = (role: Role) => ({ Authorization: `Bearer ${a.usersByRole[role].token}` });
  const get = (p: string, role: Role = 'ADMIN') => request(app).get(`/api/v1${p}`).set(auth(role));
  const post = (p: string, body: object, role: Role = 'ADMIN') => request(app).post(`/api/v1${p}`).set(auth(role)).send(body);
  const put = (p: string, body: object, role: Role = 'ADMIN') => request(app).put(`/api/v1${p}`).set(auth(role)).send(body);
  const del = (p: string, role: Role = 'ADMIN') => request(app).delete(`/api/v1${p}`).set(auth(role));
  /** Gives the test accountant a custom role with exactly these rights. */
  const accountantRights = async (rights: Rights) => {
    const r = await put(`/permissions/roles/custom/${roleId}`, { rights });
    expect(r.status).toBe(200);
  };
  const denied = (res: request.Response) => {
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PERMISSION_DENIED');
  };

  beforeAll(async () => {
    clearAccessCache();
    a = await createTestInstitution('t6-fees');
    const i = a.institutionId;
    X = (await prisma.branch.create({ data: { institutionId: i, name: 'Mirpur' } })).id;
    Y = (await prisma.branch.create({ data: { institutionId: i, name: 'Uttara' } })).id;
    const cX = (await prisma.class.create({ data: { branchId: X, name: 'Class 7', level: 7 } })).id;
    const cY = (await prisma.class.create({ data: { branchId: Y, name: 'Class 7', level: 7 } })).id;
    const mk = async (classId: string) =>
      (await prisma.student.create({ data: { institutionId: i, studentId: `T6F-${++seq}-${a.slug}`.slice(0, 60), firstName: 'Kid', lastName: `F${seq}`, classId } })).id;
    sx = await mk(cX);
    sy = await mk(cY);
    const inv = async (studentId: string) =>
      (
        await prisma.invoice.create({
          data: { institutionId: i, studentId, invoiceNo: `INV-T6F-${++seq}-${a.slug}`.slice(0, 60), totalAmount: 800, paidAmount: 0, dueAmount: 800, dueDate: new Date('2026-12-05'), status: 'UNPAID' },
        })
      ).id;
    invX = await inv(sx);
    await inv(sy);
    const role = await post('/permissions/roles/custom', { name: 'Fee desk', baseRole: 'ACCOUNTANT' });
    expect(role.status).toBe(201);
    roleId = role.body.data.id;
    expect((await put(`/permissions/users/${a.usersByRole.ACCOUNTANT.userId}/access`, { customRoleId: roleId })).status).toBe(200);
  });

  afterAll(async () => {
    if (a) {
      await prisma.userBranch.deleteMany({ where: { institutionId: a.institutionId } });
      await prisma.user.updateMany({ where: { institutionId: a.institutionId }, data: { customRoleId: null } });
      await prisma.customRole.deleteMany({ where: { institutionId: a.institutionId } });
      await prisma.roleRights.deleteMany({ where: { institutionId: a.institutionId } });
      await cleanupInstitution(a);
    }
    await disconnectFixtures();
  });

  it('defaults keep today’s access: accountant and management read dues, teachers do not', async () => {
    expect((await get('/fee-dues/grid?from=2026-12&to=2026-12', 'ACCOUNTANT')).status).toBe(200);
    expect((await get('/fee-dues/grid?from=2026-12&to=2026-12', 'MANAGEMENT')).status).toBe(200);
    expect((await get('/fee-dues/reports/options', 'MANAGEMENT')).status).toBe(200);
    expect((await get('/fee-dues/grid?from=2026-12&to=2026-12', 'TEACHER')).status).toBe(403);
    expect((await get('/print-templates', 'ACCOUNTANT')).status).toBe(200);
    expect((await get('/fees/discount-requests', 'ACCOUNTANT')).status).toBe(200);
    // ADMIN-only areas stay ADMIN-only by default.
    expect((await get('/sms-credits/overview', 'ACCOUNTANT')).status).toBe(403);
    expect((await get('/billing/platform/invoices', 'ACCOUNTANT')).status).toBe(403);
    expect((await get('/billing/platform/status', 'TEACHER')).status).toBe(200); // banner: every role
  });

  it('fee dues: view, reminders, block/exempt and reports are separate rights', async () => {
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, feeDues: ['view'] });
    expect((await get('/fee-dues/grid?from=2026-12&to=2026-12', 'ACCOUNTANT')).status).toBe(200);
    denied(await get('/fee-dues/reports/options', 'ACCOUNTANT'));
    denied(await post('/fee-dues/reminders/preview', { studentIds: [sx], channels: ['SMS'] }, 'ACCOUNTANT'));
    denied(await put(`/fee-dues/students/${sx}/exempt`, { exempt: true, reason: 'x' }, 'ACCOUNTANT'));
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, feeDues: [] });
    denied(await get('/fee-dues/grid?from=2026-12&to=2026-12', 'ACCOUNTANT'));
    // Management's own grid is untouched.
    expect((await get('/fee-dues/grid?from=2026-12&to=2026-12', 'MANAGEMENT')).status).toBe(200);
    // Removing reports from Management (built-in role grid).
    expect((await put('/permissions/roles/built-in/MANAGEMENT', { rights: { ...SYSTEM_DEFAULTS.MANAGEMENT, feeDues: ['view'] } })).status).toBe(200);
    denied(await get('/fee-dues/reports/options', 'MANAGEMENT'));
    expect((await del('/permissions/roles/built-in/MANAGEMENT')).status).toBe(200);
    expect((await get('/fee-dues/reports/options', 'MANAGEMENT')).status).toBe(200);
  });

  it('student fees: the counter needs "Collect payments"; discounts/refunds have their own row', async () => {
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, fees: ['view', 'create', 'edit', 'delete'] });
    denied(await post('/fees/counter/collect', { studentId: sx, amount: 100, method: 'CASH' }, 'ACCOUNTANT'));
    expect((await get(`/fees/counter/students/${sx}`, 'ACCOUNTANT')).status).toBe(200);

    // Discount/refund paths are gated by feeAdjustments only (not by fees).
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, feeAdjustments: ['create'] });
    denied(await get('/fees/discount-requests', 'ACCOUNTANT'));
    expect((await get('/fees/invoices?pageSize=5', 'ACCOUNTANT')).status).toBe(200);

    // Approving discounts / reversing is ADMIN-only today...
    await accountantRights(SYSTEM_DEFAULTS.ACCOUNTANT);
    denied(await post(`/fees/discount-requests/${FAKE_ID}/approve`, {}, 'ACCOUNTANT'));
    denied(await post(`/fees/payments/${FAKE_ID}/reverse`, { reason: 'Wrong amount entered' }, 'ACCOUNTANT'));
    // ...until an ADMIN ticks "Approve discounts" for this role (elevation).
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, feeAdjustments: ['view', 'create', 'approve'] });
    const approve = await post(`/fees/discount-requests/${FAKE_ID}/approve`, {}, 'ACCOUNTANT');
    expect(approve.status).not.toBe(403);
    expect([404, 422]).toContain(approve.status);
    // Elevation does not leak into other ADMIN-only fee routes.
    expect((await put('/fees/settings/monthly', {}, 'ACCOUNTANT')).status).toBe(403);
    await accountantRights(SYSTEM_DEFAULTS.ACCOUNTANT);
  });

  it('print designs: list, bulk print/export, and one invoice PDF follows Fees: View', async () => {
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, printDesigns: ['view'] });
    expect((await get('/print-templates', 'ACCOUNTANT')).status).toBe(200);
    denied(await post('/print-templates/invoices/bulk-pdf', { invoiceIds: [invX] }, 'ACCOUNTANT'));
    denied(await get('/print-templates/invoices/export?format=csv', 'ACCOUNTANT'));
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, fees: ['create'] });
    denied(await get(`/print-templates/invoices/${invX}/pdf`, 'ACCOUNTANT'));
    // Creating designs stays ADMIN-only unless elevated.
    await accountantRights(SYSTEM_DEFAULTS.ACCOUNTANT);
    denied(await post('/print-templates', { docType: 'INVOICE', name: 'Mine' }, 'ACCOUNTANT'));
  });

  it('SMS credits and platform billing: ADMIN-only until a right is ticked, then only that right', async () => {
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, smsCredits: ['view'], billing: ['view'] });
    expect((await get('/sms-credits/overview', 'ACCOUNTANT')).status).toBe(200);
    expect((await get('/sms-credits/ledger', 'ACCOUNTANT')).status).toBe(200);
    denied(await post('/sms-credits/checkout', { packId: FAKE_ID, gateway: 'BKASH' }, 'ACCOUNTANT'));
    denied(await put('/sms-credits/settings', { lowBalanceThreshold: 10 }, 'ACCOUNTANT'));
    denied(await get('/sms-credits/messages/export', 'ACCOUNTANT'));
    expect((await get('/billing/platform/invoices', 'ACCOUNTANT')).status).toBe(200);
    denied(await post('/billing/platform/checkout', { invoiceIds: [FAKE_ID], gateway: 'BKASH' }, 'ACCOUNTANT'));
    // P1b: manual bKash/Nagad submissions — listing is "view", submitting is "Pay bills".
    expect((await get('/billing/platform/manual-payments', 'ACCOUNTANT')).status).toBe(200);
    expect((await get('/billing/platform/manual-pay/options', 'ACCOUNTANT')).status).toBe(200);
    const manualBody = { kind: 'INVOICE', invoiceId: FAKE_ID, provider: 'BKASH', senderNumber: '01812345678', trxId: '9GH4K2L1MZ', amount: 100, paidAt: '2026-11-28T10:00' };
    denied(await post('/billing/platform/manual-payments', manualBody, 'ACCOUNTANT'));
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, billing: ['view', 'approve'] });
    const elevated = await post('/billing/platform/manual-payments', manualBody, 'ACCOUNTANT');
    expect(elevated.status).not.toBe(403); // reaches the service (manual pay is off here)
    expect([400, 404]).toContain(elevated.status);
    expect((await get('/billing/platform-admin/manual-payments', 'ACCOUNTANT')).status).toBe(403);
    await accountantRights({ ...SYSTEM_DEFAULTS.ACCOUNTANT, smsCredits: ['view'], billing: ['view'] });
    // Other staff roles are unchanged.
    expect((await get('/sms-credits/overview', 'MANAGEMENT')).status).toBe(403);
    // Super-admin-only routes never open.
    expect((await get('/sms-credits/admin/overview', 'ACCOUNTANT')).status).toBe(403);
    await accountantRights(SYSTEM_DEFAULTS.ACCOUNTANT);
    expect((await get('/sms-credits/overview', 'ACCOUNTANT')).status).toBe(403);
  });

  it('P4 dues (raw SQL) follow the branch limit', async () => {
    const all = await get('/fee-dues/grid?from=2026-12&to=2026-12&pageSize=200', 'ACCOUNTANT');
    expect(all.status).toBe(200);
    const idsOf = (r: request.Response) => (r.body.data.rows as { id: string }[]).map((x) => x.id);
    expect(idsOf(all)).toEqual(expect.arrayContaining([sx, sy]));
    expect((await put(`/permissions/users/${a.usersByRole.ACCOUNTANT.userId}/access`, { branchIds: [X] })).status).toBe(200);
    const scoped = await get('/fee-dues/grid?from=2026-12&to=2026-12&pageSize=200', 'ACCOUNTANT');
    expect(idsOf(scoped)).toContain(sx);
    expect(idsOf(scoped)).not.toContain(sy);
    expect(scoped.body.data.summary.students).toBe(1);
    const widget = await get('/fee-dues/widget', 'ACCOUNTANT');
    expect(widget.status).toBe(200);
    // ADMIN still sees both, and can filter by branch.
    expect(idsOf(await get('/fee-dues/grid?from=2026-12&to=2026-12&pageSize=200'))).toEqual(expect.arrayContaining([sx, sy]));
    expect(idsOf(await get(`/fee-dues/grid?from=2026-12&to=2026-12&pageSize=200&branchId=${Y}`))).toEqual([sy]);
    // A scoped user filtering by a branch outside their limit gets nothing.
    expect(idsOf(await get(`/fee-dues/grid?from=2026-12&to=2026-12&pageSize=200&branchId=${Y}`, 'ACCOUNTANT'))).toEqual([]);
    // Counter search and ledger look-ups of another branch's student: not found.
    expect((await get(`/fee-dues/students/${sy}/ledger?from=2026-12&to=2026-12`, 'ACCOUNTANT')).status).toBe(404);
    await put(`/permissions/users/${a.usersByRole.ACCOUNTANT.userId}/access`, { branchIds: [] });
  });

  it('every grid change is audit-logged', async () => {
    const n = await prisma.auditLog.count({ where: { institutionId: a.institutionId, action: { in: ['CUSTOM_ROLE_UPDATE', 'ROLE_RIGHTS_UPDATE', 'ROLE_RIGHTS_RESET', 'USER_ACCESS_UPDATE'] } } });
    expect(n).toBeGreaterThanOrEqual(10);
  });
});
