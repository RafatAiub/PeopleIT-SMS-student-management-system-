// P2b — pure helpers: discount cap, template rendering, SMS segment count.
import {
  DEFAULT_GUARDIAN_TEMPLATES,
  dateText,
  discountCap,
  isAdminRole,
  monthText,
  overLimit,
  pickTemplate,
  renderGuardianTemplate,
  sampleVars,
  takaText,
  unknownGuardianPlaceholders,
} from '../src/modules/fees/student-fees/studentFees.p2b.logic';
import { countSmsSegments } from '../src/modules/campaigns/smsSegments';
import { SettingsDto } from '../src/modules/fees/student-fees/studentFees.dto';

describe('P2b discount cap', () => {
  it('NONE has no cap; FIXED is the amount; PERCENT is floored to the paisa', () => {
    expect(discountCap('NONE', 100, 1000)).toBeNull();
    expect(discountCap('FIXED', null, 1000)).toBeNull();
    expect(discountCap('FIXED', 200, 1000)).toBe(200);
    expect(discountCap('PERCENT', 10, 1000)).toBe(100);
    expect(discountCap('PERCENT', 10, 333.33)).toBe(33.33);
    expect(discountCap('PERCENT', 15, 0.5)).toBe(0.07);
    expect(discountCap('PERCENT', 150, 200)).toBe(200); // clamped to 100%
  });

  it('overLimit lists only the discounts above the cap', () => {
    const r = overLimit('FIXED', 200, [
      { invoiceId: 'a', amount: 200, due: 1000 },
      { invoiceId: 'b', amount: 200.01, due: 1000 },
    ]);
    expect(r).toEqual([{ invoiceId: 'b', amount: 200.01, cap: 200 }]);
    expect(overLimit('PERCENT', 10, [{ invoiceId: 'c', amount: 101, due: 1000 }])).toHaveLength(1);
    expect(overLimit('NONE', null, [{ invoiceId: 'd', amount: 1e6, due: 1 }])).toHaveLength(0);
  });

  it('ADMIN and SUPER_ADMIN are never limited', () => {
    expect(isAdminRole('ADMIN')).toBe(true);
    expect(isAdminRole('SUPER_ADMIN')).toBe(true);
    expect(isAdminRole('ACCOUNTANT')).toBe(false);
  });
});

describe('P2b guardian templates', () => {
  it('fills placeholders and leaves unknown ones as typed', () => {
    const out = renderGuardianTemplate('Hi {student}, {amount} by {dueDate} {nope}', { student: 'Ayesha', amount: '1,300', dueDate: '10 December 2026' });
    expect(out).toBe('Hi Ayesha, 1,300 by 10 December 2026 {nope}');
    expect(unknownGuardianPlaceholders('{student} {receiptNo} {x}', 'INVOICE')).toEqual(['{receiptNo}', '{x}']);
    expect(unknownGuardianPlaceholders('{student} {receiptNo} {due}', 'PAYMENT')).toEqual([]);
  });

  it('blank saved template falls back to the built-in one', () => {
    expect(pickTemplate('INVOICE', 'BN', '  ')).toBe(DEFAULT_GUARDIAN_TEMPLATES.INVOICE.BN);
    expect(pickTemplate('PAYMENT', 'EN', 'Custom {amount}')).toBe('Custom {amount}');
  });

  it('formats month, date and taka in both languages', () => {
    expect(monthText('2026-12', 'EN')).toBe('December 2026');
    expect(monthText('2027-01', 'BN')).toBe('জানুয়ারি 2027');
    // 9 Dec 18:00 UTC is 10 Dec in Dhaka.
    expect(dateText(new Date('2026-12-09T18:00:00.000Z'), 'EN')).toBe('10 December 2026');
    expect(takaText(1300)).toBe('1,300');
    expect(takaText(12.5)).toBe('12.50');
  });

  it('segment count: the English default fits one GSM SMS; Bangla is Unicode', () => {
    const en = renderGuardianTemplate(DEFAULT_GUARDIAN_TEMPLATES.INVOICE.EN, sampleVars('EN', 'Green Valley School'));
    const enSeg = countSmsSegments(en);
    expect(enSeg.encoding).toBe('GSM');
    expect(enSeg.segments).toBe(1);
    const bn = renderGuardianTemplate(DEFAULT_GUARDIAN_TEMPLATES.INVOICE.BN, sampleVars('BN', 'Green Valley School'));
    const bnSeg = countSmsSegments(bn);
    expect(bnSeg.encoding).toBe('UNICODE');
    expect(bnSeg.segments).toBeGreaterThanOrEqual(2);
    expect(bn).not.toMatch(/\{\w+\}/);
  });

  it('settings DTO validates the new fields', () => {
    expect(() => SettingsDto.parse({ discountLimitMode: 'HALF' })).toThrow();
    expect(() => SettingsDto.parse({ guardianNotifyLanguage: 'FR' })).toThrow();
    expect(() => SettingsDto.parse({ guardianInvoiceTemplateEn: 'x'.repeat(1001) })).toThrow();
    expect(SettingsDto.parse({ discountLimitMode: 'PERCENT', discountLimitValue: '10' }).discountLimitValue).toBe(10);
  });
});
