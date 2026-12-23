// AI fee recovery — pure rules (no DB): family grouping, skip reasons, the
// SMS template and the settings parser.
//   node ../node_modules/jest/bin/jest.js --runInBand tests/ai-fee-recovery-logic.test.ts

import {
  builtinTemplate,
  groupFamilies,
  renderRecovery,
  skipReason,
  usableAiTemplate,
  type FamilyDue,
} from '../src/modules/ai/feeRecovery.logic';
import { parseFeeRecoverySettings, FEE_RECOVERY_DEFAULTS, taskForFeature } from '../src/modules/ai/ai.settings.logic';
import type { DefaulterRow } from '../src/modules/fee-dues/dues.service';

const NOW = new Date('2026-12-23T06:00:00Z');
const DAY = 86_400_000;

function row(p: Partial<DefaulterRow> & { id: string }): DefaulterRow {
  return {
    studentCode: p.id.toUpperCase(),
    name: `Student ${p.id}`,
    rollNumber: null,
    className: 'Class 5',
    sectionName: 'A',
    monthsDue: 1,
    months: ['2026-11'],
    amountDue: 1000,
    oldestDueDate: new Date(NOW.getTime() - 10 * DAY),
    lastPaymentAt: null,
    lastRemindedAt: null,
    guardianName: 'Karim Uddin',
    guardianPhone: '01711000001',
    guardianEmail: null,
    ...p,
  };
}

const opts = { minDaysBetween: 7, minAmount: 1, now: NOW };

describe('groupFamilies', () => {
  it('merges siblings with the same guardian phone into one family (amounts summed, oldest days max)', () => {
    const fams = groupFamilies(
      [
        row({ id: 'a', name: 'Rahim Uddin', amountDue: 1500.5, oldestDueDate: new Date(NOW.getTime() - 40 * DAY) }),
        // same number written differently
        row({ id: 'b', name: 'Karima Uddin', amountDue: 700.25, guardianPhone: '+880 1711-000001', oldestDueDate: new Date(NOW.getTime() - 5 * DAY) }),
        row({ id: 'c', name: 'Other Child', guardianPhone: '01811000002', amountDue: 300 }),
      ],
      NOW,
    );
    expect(fams).toHaveLength(2);
    const f = fams.find((x) => x.students.length === 2)!;
    expect(f.phone).toBe('8801711000001');
    expect(f.amount).toBe(2200.75);
    expect(f.oldestOverdueDays).toBe(40);
    expect(f.students.map((s) => s.id).sort()).toEqual(['a', 'b']);
    // the primary student is the one owing most
    expect(f.primaryStudentId).toBe('a');
  });

  it('keeps students without a phone as their own family each', () => {
    const fams = groupFamilies([row({ id: 'a', guardianPhone: null }), row({ id: 'b', guardianPhone: 'abc' })], NOW);
    expect(fams).toHaveLength(2);
    expect(fams.every((f) => f.phone === null)).toBe(true);
  });

  it('takes the latest reminder of any child as the family reminder date', () => {
    const recent = new Date(NOW.getTime() - 2 * DAY);
    const [f] = groupFamilies([row({ id: 'a', lastRemindedAt: new Date(NOW.getTime() - 30 * DAY) }), row({ id: 'b', lastRemindedAt: recent })], NOW);
    expect(f.lastRemindedAt?.getTime()).toBe(recent.getTime());
  });
});

describe('skipReason', () => {
  const fam = (p: Partial<FamilyDue>): FamilyDue => ({ ...groupFamilies([row({ id: 'a' })], NOW)[0], ...p });

  it('eligible family → null', () => {
    expect(skipReason(fam({}), opts)).toBeNull();
  });
  it('reminded 3 days ago with a 7-day gap → RECENTLY_REMINDED', () => {
    expect(skipReason(fam({ lastRemindedAt: new Date(NOW.getTime() - 3 * DAY) }), opts)).toBe('RECENTLY_REMINDED');
  });
  it('reminded 8 days ago with a 7-day gap → eligible', () => {
    expect(skipReason(fam({ lastRemindedAt: new Date(NOW.getTime() - 8 * DAY) }), opts)).toBeNull();
  });
  it('gap 0 never blocks', () => {
    expect(skipReason(fam({ lastRemindedAt: new Date(NOW.getTime() - 60_000) }), { ...opts, minDaysBetween: 0 })).toBeNull();
  });
  it('no phone → NO_PHONE', () => {
    expect(skipReason(fam({ phone: null }), opts)).toBe('NO_PHONE');
  });
  it('amount 0.5 with minimum 1 → BELOW_MIN', () => {
    expect(skipReason(fam({ amount: 0.5 }), opts)).toBe('BELOW_MIN');
  });
});

describe('SMS text', () => {
  const vars = { students: 'Rahim & Karima', amount: 2200.75, days: 40, school: 'Green School' };

  it('built-in templates fill every placeholder in both languages and all tones', () => {
    for (const lang of ['en', 'bn'] as const) {
      for (const tone of ['formal', 'friendly', 'urgent'] as const) {
        const t = renderRecovery(builtinTemplate(lang, tone), vars);
        expect(t).not.toMatch(/[{}]/);
        expect(t).toContain('Rahim & Karima');
        expect(t).toContain('2,201');
        expect(t).toContain('Green School');
      }
    }
  });

  it('accepts an AI template only when it keeps the amount and student placeholders and nothing else', () => {
    expect(usableAiTemplate('Dear guardian, {students} owes BDT {amount}. - {school}')).toBe('Dear guardian, {students} owes BDT {amount}. - {school}');
    expect(usableAiTemplate('"Dear guardian, {students} owes BDT {amount}."')).toBe('Dear guardian, {students} owes BDT {amount}.');
    expect(usableAiTemplate('Dear guardian, Rahim owes BDT 2000.')).toBeNull(); // invented values
    expect(usableAiTemplate('{students} owes {amount} by {date}')).toBeNull(); // unknown placeholder
    expect(usableAiTemplate('')).toBeNull();
  });
});

describe('fee recovery settings', () => {
  it('defaults: auto-prepare off, 7-day gap, ৳1 minimum', () => {
    expect(parseFeeRecoverySettings(null)).toEqual(FEE_RECOVERY_DEFAULTS);
    expect(FEE_RECOVERY_DEFAULTS).toMatchObject({ autoPrepare: false, minDaysBetween: 7, minAmount: 1 });
  });
  it('keeps valid values and drops bad ones', () => {
    const s = parseFeeRecoverySettings({ autoPrepare: true, minDaysBetween: 14, minAmount: 'x', language: 'en', tone: 'shouty' });
    expect(s).toMatchObject({ autoPrepare: true, minDaysBetween: 14, minAmount: 1, language: 'en', tone: FEE_RECOVERY_DEFAULTS.tone });
  });
  it('fee_recovery runs under the GENERAL AI task', () => {
    expect(taskForFeature('fee_recovery')).toBe('GENERAL');
  });
});
