import { addDays, reminderDue, reminderText, guardianPhone } from '../src/modules/coaching/coaching.logic';

// Coaching mode — automatic instalment SMS follow-up rules. No DB.
//   npx jest --runInBand tests/coaching-reminders-logic.test.ts

describe('coaching reminder rules', () => {
  const fresh = { dueDate: '2027-02-10', dueReminderAt: null, overdueReminderAt: null };

  it('addDays handles month ends', () => {
    expect(addDays('2027-02-27', 3)).toBe('2027-03-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('DUE from 3 days before up to the due day, once', () => {
    expect(reminderDue(fresh, 'UNPAID', '2027-02-06')).toBeNull();
    expect(reminderDue(fresh, 'UNPAID', '2027-02-07')).toBe('DUE');
    expect(reminderDue(fresh, 'PARTIAL', '2027-02-10')).toBe('DUE');
    expect(reminderDue({ ...fresh, dueReminderAt: new Date() }, 'UNPAID', '2027-02-08')).toBeNull();
  });

  it('OVERDUE from the day after due for 7 days, once', () => {
    expect(reminderDue(fresh, 'OVERDUE', '2027-02-11')).toBe('OVERDUE');
    expect(reminderDue(fresh, 'UNPAID', '2027-02-17')).toBe('OVERDUE');
    expect(reminderDue(fresh, 'UNPAID', '2027-02-18')).toBeNull();
    expect(reminderDue({ ...fresh, overdueReminderAt: new Date() }, 'OVERDUE', '2027-02-12')).toBeNull();
  });

  it('never for paid or cancelled invoices', () => {
    expect(reminderDue(fresh, 'PAID', '2027-02-09')).toBeNull();
    expect(reminderDue(fresh, 'CANCELLED', '2027-02-12')).toBeNull();
  });

  it('short plain-ASCII text with amount and date', () => {
    const t = reminderText('DUE', { school: 'Udvash', student: 'Rafi Ahmed', course: 'Physics', amount: 1500, dueDate: '2027-02-10' });
    expect(t).toContain('Tk 1500');
    expect(t).toContain('2027-02-10');
    expect(t).toContain('Physics');
    expect(t).toMatch(/^[\x20-\x7E]+$/);
    expect(reminderText('OVERDUE', { school: 'U', student: 'R', course: 'P', amount: 99.5, dueDate: '2027-02-10' })).toMatch(/overdue/i);
  });

  it('phone: primary guardian, then any guardian, then the student', () => {
    expect(guardianPhone([{ isPrimary: false, phone: '017' }, { isPrimary: true, phone: '018' }], '019')).toBe('018');
    expect(guardianPhone([{ isPrimary: false, phone: ' ' }, { isPrimary: false, phone: '017' }], '019')).toBe('017');
    expect(guardianPhone([], '019')).toBe('019');
    expect(guardianPhone([], null)).toBeNull();
  });
});
