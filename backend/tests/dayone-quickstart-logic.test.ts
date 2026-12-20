import {
  QUICK_START_TEMPLATES,
  QUICK_START_TEMPLATE_KEYS,
  planQuickStart,
  quickStartSessionFor,
  sameName,
  templateForInstitutionType,
} from '../src/modules/saas/quickStart.templates';
import { computeChecklist, ONBOARDING_STEP_KEYS, type OnboardingFacts } from '../src/modules/saas/onboarding.logic';

// =============================================================================
// Day 1 in 10 minutes — pure template + planning logic (no DB).
// =============================================================================

const NOTHING = { classNames: [], subjectNames: [], feeHeadNames: [], academicYears: 0 };

describe('quick-start templates', () => {
  it('offers school, madrasa and coaching templates', () => {
    const kinds = new Set(QUICK_START_TEMPLATE_KEYS.map((k) => QUICK_START_TEMPLATES[k].kind));
    expect([...kinds].sort()).toEqual(['coaching', 'madrasa', 'school']);
  });

  it('every template has classes, sections, subjects, fee heads and a tuition-style head', () => {
    for (const key of QUICK_START_TEMPLATE_KEYS) {
      const t = QUICK_START_TEMPLATES[key];
      expect(t.classes.length).toBeGreaterThan(0);
      expect(t.sections.length).toBeGreaterThan(0);
      expect(t.subjects.length).toBeGreaterThan(0);
      expect(t.feeHeads.length).toBeGreaterThan(0);
      expect(t.feeHeads.filter((f) => f.tuition)).toHaveLength(1);
      // every offering points at a class and a subject that the template creates
      const subjectNames = t.subjects.map((s) => s.name);
      for (const o of t.offerings) {
        for (const c of o.classNames) expect(t.classes).toContain(c);
        for (const s of o.subjects) expect(subjectNames).toContain(s);
      }
      // no duplicate names inside a template
      expect(new Set(t.classes.map((c) => c.toLowerCase())).size).toBe(t.classes.length);
      expect(new Set(subjectNames.map((c) => c.toLowerCase())).size).toBe(subjectNames.length);
      // Bangla names for subjects and fee heads
      for (const s of t.subjects) expect(s.nameBn).toMatch(/[ঀ-৿]/);
      for (const f of t.feeHeads) expect(f.nameBn).toMatch(/[ঀ-৿]/);
    }
  });

  it('school templates follow Bangladesh class names', () => {
    expect(QUICK_START_TEMPLATES.school_primary.classes).toEqual(['Play', 'Nursery', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5']);
    expect(QUICK_START_TEMPLATES.school_high.classes).toEqual(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);
    expect(QUICK_START_TEMPLATES.school_full.classes).toHaveLength(12);
    expect(QUICK_START_TEMPLATES.school_full.subjects.map((s) => s.name)).toEqual(expect.arrayContaining(['Bangla', 'English', 'Mathematics']));
  });

  it('madrasa templates cover Ibtedayi/Dakhil and Nazera/Hifz', () => {
    expect(QUICK_START_TEMPLATES.madrasa_alia.classes).toEqual(expect.arrayContaining(['Ibtedayi 1', 'Ibtedayi 5', 'Dakhil 6', 'Dakhil 10']));
    expect(QUICK_START_TEMPLATES.madrasa_qawmi.classes).toEqual(expect.arrayContaining(['Nurani', 'Nazera', 'Hifz']));
  });

  it('coaching uses batches', () => {
    expect(QUICK_START_TEMPLATES.coaching.classes).toEqual(['SSC Batch', 'HSC Batch', 'Admission Batch']);
    expect(QUICK_START_TEMPLATES.coaching.institutionType).toBe('COACHING');
  });

  it('suggests a template from the stored institution type', () => {
    expect(templateForInstitutionType('PRIMARY')).toBe('school_primary');
    expect(templateForInstitutionType('DAKHIL_ALIM')).toBe('madrasa_alia');
    expect(templateForInstitutionType('QAWMI')).toBe('madrasa_qawmi');
    expect(templateForInstitutionType('COACHING')).toBe('coaching');
    expect(templateForInstitutionType(null)).toBeNull();
    expect(templateForInstitutionType('OTHER')).toBeNull();
  });
});

describe('planQuickStart', () => {
  const now = new Date('2026-06-10T00:00:00Z');

  it('plans everything for an empty school', () => {
    const p = planQuickStart('school_primary', NOTHING, now);
    expect(p.classes).toEqual(QUICK_START_TEMPLATES.school_primary.classes);
    expect(p.skipped.classes).toEqual([]);
    expect(p.subjects.map((s) => s.name)).toEqual(QUICK_START_TEMPLATES.school_primary.subjects.map((s) => s.name));
    expect(p.feeHeads).toHaveLength(QUICK_START_TEMPLATES.school_primary.feeHeads.length);
    expect(p.sessionYear).toMatchObject({ label: '2026' });
    expect(p.offerings.length).toBeGreaterThan(0);
  });

  it('skips classes, subjects and fee heads that already exist (case and spacing ignored)', () => {
    const p = planQuickStart(
      'school_primary',
      { classNames: ['class  1', 'NURSERY'], subjectNames: ['bangla'], feeHeadNames: ['admission fee'], academicYears: 0 },
      now,
    );
    expect(p.classes).not.toContain('Class 1');
    expect(p.classes).not.toContain('Nursery');
    expect(p.skipped.classes).toEqual(['Nursery', 'Class 1']);
    expect(p.subjects.map((s) => s.name)).not.toContain('Bangla');
    expect(p.skipped.subjects).toEqual(['Bangla']);
    expect(p.feeHeads.map((f) => f.name)).not.toContain('Admission Fee');
    expect(p.skipped.feeHeads).toEqual(['Admission Fee']);
  });

  it('creates no session when the school already has one', () => {
    const p = planQuickStart('coaching', { ...NOTHING, academicYears: 1 }, now);
    expect(p.sessionYear).toBeNull();
    expect(p.skipped.sessionYear).toBe(true);
  });

  it('a fully set-up school gets nothing new', () => {
    const t = QUICK_START_TEMPLATES.madrasa_alia;
    const p = planQuickStart(
      'madrasa_alia',
      { classNames: t.classes, subjectNames: t.subjects.map((s) => s.name), feeHeadNames: t.feeHeads.map((f) => f.name), academicYears: 2 },
      now,
    );
    expect(p.classes).toEqual([]);
    expect(p.subjects).toEqual([]);
    expect(p.feeHeads).toEqual([]);
    expect(p.sessionYear).toBeNull();
  });

  it('sameName ignores case and extra spaces', () => {
    expect(sameName(' Class  1 ', 'class 1')).toBe(true);
    expect(sameName('Class 1', 'Class 10')).toBe(false);
  });
});

describe('quickStartSessionFor', () => {
  it('uses the calendar year (Bangladesh sessions run January to December)', () => {
    const s = quickStartSessionFor(new Date('2026-03-15T00:00:00Z'));
    expect(s.label).toBe('2026');
    expect(s.startDate.toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(s.endDate.toISOString().slice(0, 10)).toBe('2026-12-31');
  });

  it('from November it prepares next year’s session (admission season)', () => {
    expect(quickStartSessionFor(new Date('2026-11-02T00:00:00Z')).label).toBe('2027');
    expect(quickStartSessionFor(new Date('2026-12-20T00:00:00Z')).label).toBe('2027');
    expect(quickStartSessionFor(new Date('2026-10-31T00:00:00Z')).label).toBe('2026');
  });
});

describe('onboarding checklist order (Day 1)', () => {
  const empty: OnboardingFacts = {
    profileComplete: false, hasLogo: false, academicYears: 0, classes: 0, sections: 0, subjects: 0,
    teachers: 0, students: 0, feeHeads: 0, gradingScales: 0, notices: 0,
  };

  it('starts with classes, then sections, then students', () => {
    expect(ONBOARDING_STEP_KEYS.slice(0, 3)).toEqual(['classes', 'sections', 'students']);
    expect(computeChecklist(empty, { skippedSteps: [], dismissed: false }).nextStep?.key).toBe('classes');
  });

  it('after a template: students is the next open step', () => {
    const seeded = { ...empty, academicYears: 1, classes: 7, sections: 14, subjects: 6, feeHeads: 4 };
    const c = computeChecklist(seeded, { skippedSteps: [], dismissed: false });
    expect(c.nextStep?.key).toBe('students');
    for (const k of ['classes', 'sections', 'academic_year', 'subjects', 'fee_heads']) {
      expect(c.items.find((i) => i.key === k)?.done).toBe(true);
    }
  });
});
