// P2b — guardian SMS/email on new invoices (single, bulk, monthly) and on
// payments: sent once per invoice when ON, never when OFF. sendSms and
// sendEmail are mocked — nothing is ever transmitted.
const mockSendSms = jest.fn();
jest.mock('../src/utils/sms.service', () => {
  const actual = jest.requireActual('../src/utils/sms.service');
  return { __esModule: true, ...actual, sendSms: (...a: unknown[]) => mockSendSms(...a) };
});
const mockSendEmail = jest.fn();
jest.mock('../src/modules/email/sender', () => ({ __esModule: true, sendEmail: (...a: unknown[]) => mockSendEmail(...a) }));
jest.mock('../src/modules/notifications/notifications.service', () => ({
  __esModule: true,
  notifySafe: jest.fn(),
  notify: jest.fn(),
  buildDedupeKey: (...p: string[]) => p.join(':'),
}));
jest.mock('../src/queues/reminderQueue', () => ({
  __esModule: true,
  feeReminderQueue: { add: jest.fn(), addBulk: jest.fn() },
  scheduleFeeDueReminders: jest.fn(),
}));
jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import { generateMonthly } from '../src/modules/fees/student-fees/studentFees.monthly';
import { updateSettings } from '../src/modules/fees/student-fees/studentFees.settings';
import { collect } from '../src/modules/fees/student-fees/studentFees.counter';
import { CollectDto } from '../src/modules/fees/student-fees/studentFees.dto';
import { flushGuardianNotifications, notifyGuardiansOnInvoices } from '../src/modules/fees/student-fees/studentFees.guardianNotify';
import { FeeService } from '../src/modules/fees/fee.service';
import { generateBulkInvoices } from '../src/modules/fees/bulk/bulk.service';
import { BulkInvoiceDto } from '../src/modules/fees/bulk/bulk.dto';
import { prisma, disconnectFixtures } from './helpers/fixtures';
import { makeStudent, p2Cleanup, p2Setup, type P2Fixture } from './helpers/p2-fees-fixtures';

jest.setTimeout(180000);

describe('P2b guardian notifications', () => {
  let p: P2Fixture;
  let noGuardianKid: string;

  const deliveries = (templateKey: string, channel?: 'SMS' | 'EMAIL') =>
    prisma.notificationDelivery.findMany({ where: { institutionId: p.fx.institutionId, templateKey, ...(channel ? { channel } : {}) } });
  const smsTo = (phone: string) => mockSendSms.mock.calls.filter((c) => c[0] === phone);

  beforeAll(async () => {
    p = await p2Setup(`p2b-notify-${Date.now()}`);
    await prisma.guardian.update({ where: { id: p.fx.guardianId }, data: { phone: '01712345678', email: 'parent@example.test', firstName: 'Rahim', lastName: 'Uddin' } });
    await prisma.student.update({ where: { id: p.fx.studentId }, data: { firstName: 'Ayesha', lastName: 'Rahman', phone: '01812345678' } });
    noGuardianKid = (await makeStudent(p)).id;
  }, 120000);

  afterAll(async () => {
    await p2Cleanup(p);
    await disconnectFixtures();
  }, 120000);

  beforeEach(() => {
    mockSendSms.mockReset();
    mockSendSms.mockResolvedValue({ success: true, status: 'SENT', message: 'Ok: sent', to: '8801712345678' });
    mockSendEmail.mockReset();
    mockSendEmail.mockResolvedValue({ ok: true, status: 'SENT', logId: 'log-1' });
  });

  it('OFF by default: a monthly run sends nothing to guardians', async () => {
    const r = await generateMonthly(p.fx.institutionId, '2026-12', { userId: p.admin.userId });
    expect(r.createdCount).toBe(2);
    await flushGuardianNotifications();
    expect(mockSendSms).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(await deliveries('GUARDIAN_INVOICE')).toHaveLength(0);
  });

  it('monthly (ON): one SMS + one email to the primary guardian per invoice, in Bangla by default; never twice', async () => {
    await updateSettings(p.admin, { notifyGuardianSmsOnInvoice: true, notifyGuardianEmailOnInvoice: true });
    const r = await generateMonthly(p.fx.institutionId, '2027-01', { userId: p.admin.userId });
    expect(r.createdCount).toBe(2);
    await flushGuardianNotifications();

    // Only Ayesha has a guardian; the other student is recorded SKIPPED (never the student's own phone).
    expect(mockSendSms).toHaveBeenCalledTimes(1);
    const [to, body, opts] = mockSendSms.mock.calls[0];
    expect(to).toBe('8801712345678');
    expect(body).toContain('Ayesha Rahman');
    expect(body).toContain('জানুয়ারি 2027');
    expect(body).toContain('1,300');
    expect(opts).toMatchObject({ institutionId: p.fx.institutionId, purpose: 'FEE_INVOICE' }); // P5 school credits
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(mockSendEmail.mock.calls[0][0]).toMatchObject({ to: 'parent@example.test', institutionId: p.fx.institutionId });

    const sms = await deliveries('GUARDIAN_INVOICE', 'SMS');
    expect(sms.map((d) => d.status).sort()).toEqual(['SENT', 'SKIPPED']);
    const skipped = sms.find((d) => d.status === 'SKIPPED')!;
    expect(skipped.error).toMatch(/no valid BD mobile/);
    const kidInvoice = await prisma.invoice.findFirstOrThrow({ where: { studentId: noGuardianKid, feePeriod: { period: '2027-01' } } });
    expect(skipped.dedupeKey).toContain(kidInvoice.id);

    // Re-sending for the same invoices (retry / duplicate call) is a no-op.
    const ids = (await prisma.invoice.findMany({ where: { institutionId: p.fx.institutionId, feePeriod: { period: '2027-01' } }, select: { id: true } })).map((i) => i.id);
    const again = await notifyGuardiansOnInvoices(p.fx.institutionId, ids);
    expect(again.sms.DUPLICATE).toBe(2);
    expect(mockSendSms).toHaveBeenCalledTimes(1);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it('single invoice (ON): one SMS for the new invoice', async () => {
    const inv = await FeeService.createInvoice(p.fx.institutionId, {
      studentId: p.fx.studentId,
      dueDate: new Date('2027-02-10T00:00:00.000Z').toISOString(),
      applyConcessions: false,
      items: [{ feeCategoryId: p.admissionId, description: 'Admission', amount: 5000, discount: 0 }],
    });
    await flushGuardianNotifications();
    expect(smsTo('8801712345678')).toHaveLength(1);
    expect(mockSendSms.mock.calls[0][1]).toContain(inv!.invoiceNo);
    expect(mockSendSms.mock.calls[0][1]).toContain('5,000');
    expect(mockSendSms.mock.calls[0][2]).toMatchObject({ sourceRef: inv!.id });
  });

  it('bulk wizard (ON): one SMS per invoice whose student has a guardian', async () => {
    const res = await generateBulkInvoices(
      p.fx.institutionId,
      p.admin.userId,
      BulkInvoiceDto.parse({ classId: p.classId, period: 'Exam fee 2027', dueDate: new Date('2027-03-10T00:00:00.000Z').toISOString(), items: [{ feeCategoryId: p.admissionId, amount: 250 }] }),
    );
    expect(res.createdCount).toBe(2);
    await flushGuardianNotifications();
    expect(mockSendSms).toHaveBeenCalledTimes(1);
    expect(mockSendSms.mock.calls[0][1]).toContain('250');
  });

  it('English + custom template; unknown placeholders stay as typed; SMS-only when email is off', async () => {
    await updateSettings(p.admin, { guardianNotifyLanguage: 'EN', guardianInvoiceTemplateEn: 'Fee {amount} for {student}, {month}, by {dueDate}. {school} {oops}', notifyGuardianEmailOnInvoice: false });
    await FeeService.createInvoice(p.fx.institutionId, {
      studentId: p.fx.studentId,
      dueDate: new Date('2027-04-09T18:00:00.000Z').toISOString(),
      applyConcessions: false,
      items: [{ feeCategoryId: p.admissionId, description: 'Admission', amount: 99.5, discount: 0 }],
    });
    await flushGuardianNotifications();
    const body = mockSendSms.mock.calls[0][1] as string;
    expect(body).toMatch(/^Fee 99\.50 for Ayesha Rahman, April 2027, by 10 April 2027\. .+ \{oops\}$/);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('honest status: insufficient school SMS credits is recorded SKIPPED, not SENT', async () => {
    mockSendSms.mockResolvedValue({ success: false, status: 'SKIPPED', reason: 'INSUFFICIENT_CREDITS', message: 'Not enough SMS credits' });
    const inv = await FeeService.createInvoice(p.fx.institutionId, {
      studentId: p.fx.studentId,
      dueDate: new Date('2027-05-10T00:00:00.000Z').toISOString(),
      applyConcessions: false,
      items: [{ feeCategoryId: p.admissionId, description: 'Admission', amount: 10, discount: 0 }],
    });
    await flushGuardianNotifications();
    const row = await prisma.notificationDelivery.findFirstOrThrow({ where: { institutionId: p.fx.institutionId, templateKey: 'GUARDIAN_INVOICE', channel: 'SMS', dedupeKey: { contains: inv!.id } } });
    expect(row.status).toBe('SKIPPED');
    expect(row.error).toBe('Not enough SMS credits');
  });

  it('payment receipt: OFF sends nothing; ON sends one SMS + email per payment with the receipt number', async () => {
    await updateSettings(p.admin, { notifyGuardianSmsOnInvoice: false });
    const inv = await prisma.invoice.findFirstOrThrow({ where: { institutionId: p.fx.institutionId, studentId: p.fx.studentId, feePeriod: { period: '2027-01' } } });

    await collect(p.accountant, CollectDto.parse({ studentId: p.fx.studentId, allocations: [{ invoiceId: inv.id, amount: 300 }], method: 'CASH' }));
    await flushGuardianNotifications();
    expect(mockSendSms).not.toHaveBeenCalled();

    await updateSettings(p.admin, { notifyGuardianOnPayment: true, guardianNotifyLanguage: 'BN' });
    const res = await collect(p.accountant, CollectDto.parse({ studentId: p.fx.studentId, allocations: [{ invoiceId: inv.id, amount: 500 }], method: 'CASH' }));
    await flushGuardianNotifications();
    expect(mockSendSms).toHaveBeenCalledTimes(1);
    const body = mockSendSms.mock.calls[0][1] as string;
    expect(body).toContain(res.payments[0].receiptNo!);
    expect(body).toContain('500');
    expect(body).toContain('বাকি 500'); // 1300 − 300 − 500
    expect(mockSendSms.mock.calls[0][2]).toMatchObject({ purpose: 'FEE_RECEIPT', sourceRef: res.payments[0].paymentId });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(await deliveries('GUARDIAN_PAYMENT', 'SMS')).toHaveLength(1);
  });
});
