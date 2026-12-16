import { JUZ_STARTS, SURAHS, TOTAL_AYAHS } from '../src/modules/hifz/quran.data';
import {
  ayahIndex,
  ayahsInParas,
  ayahsInRange,
  buildHeatmap,
  buildParaGrid,
  currentPositionOf,
  entryProblem,
  estimateCompletion,
  juzAyahCount,
  juzOf,
  markCurrentPara,
  MIN_PACE_DAYS,
  mergeConfig,
  monthlyRow,
  newAyahsBetween,
  parseDay,
  percentOfParas,
  percentOfQuran,
  positionOf,
} from '../src/modules/hifz/hifz.logic';

// Pure tests: Qur'an data integrity, range math, juz lookup, percent, pace.

describe('T15 Qur\'an data', () => {
  it('has 114 surahs, numbered 1..114, and 6,236 ayahs', () => {
    expect(SURAHS).toHaveLength(114);
    SURAHS.forEach((s, i) => expect(s.number).toBe(i + 1));
    expect(SURAHS.reduce((n, s) => n + s.ayahCount, 0)).toBe(6236);
    expect(TOTAL_AYAHS).toBe(6236);
  });

  it('knows famous surah sizes and names in all three languages', () => {
    const by = (n: number) => SURAHS[n - 1];
    expect([by(1).ayahCount, by(2).ayahCount, by(9).ayahCount, by(36).ayahCount, by(112).ayahCount, by(114).ayahCount]).toEqual([7, 286, 129, 83, 4, 6]);
    expect(by(1).nameBn).toBe('আল-ফাতিহা');
    expect(by(114).nameEn).toBe('An-Nas');
    for (const s of SURAHS) {
      expect(s.nameAr.length).toBeGreaterThan(0);
      expect(s.nameEn.length).toBeGreaterThan(0);
      expect(s.nameBn.length).toBeGreaterThan(0);
    }
  });

  it('has 30 contiguous juz starting at 1:1 and ending with 78:1', () => {
    expect(JUZ_STARTS).toHaveLength(30);
    expect(JUZ_STARTS[0]).toEqual({ juz: 1, surah: 1, ayah: 1 });
    expect(JUZ_STARTS[29]).toEqual({ juz: 30, surah: 78, ayah: 1 });
    JUZ_STARTS.forEach((j, i) => expect(j.juz).toBe(i + 1));
    const idx = JUZ_STARTS.map((j) => ayahIndex(j.surah, j.ayah));
    for (let i = 1; i < idx.length; i++) expect(idx[i]).toBeGreaterThan(idx[i - 1]);
  });

  it('juz sizes match the standard table and add up to 6,236', () => {
    const expected = [148, 111, 126, 131, 124, 110, 149, 142, 159, 127, 151, 170, 154, 227, 185, 269, 190, 202, 339, 171, 178, 169, 357, 175, 246, 195, 399, 137, 431, 564];
    expect(Array.from({ length: 30 }, (_, i) => juzAyahCount(i + 1))).toEqual(expected);
    expect(expected.reduce((a, b) => a + b, 0)).toBe(6236);
  });
});

describe('T15 position math', () => {
  it('ayah index and position are inverses over the whole Qur\'an', () => {
    for (let i = 1; i <= TOTAL_AYAHS; i++) {
      const p = positionOf(i);
      expect(ayahIndex(p.surah, p.ayah)).toBe(i);
    }
    expect(positionOf(1)).toEqual({ surah: 1, ayah: 1 });
    expect(positionOf(7)).toEqual({ surah: 1, ayah: 7 });
    expect(positionOf(8)).toEqual({ surah: 2, ayah: 1 });
    expect(positionOf(6236)).toEqual({ surah: 114, ayah: 6 });
  });

  it('throws on positions that do not exist', () => {
    expect(() => ayahIndex(1, 8)).toThrow();
    expect(() => ayahIndex(115, 1)).toThrow();
    expect(() => ayahIndex(0, 1)).toThrow();
    expect(() => positionOf(0)).toThrow();
    expect(() => positionOf(6237)).toThrow();
  });

  it('counts ayahs in a range, both ends included', () => {
    expect(ayahsInRange(1, 1, 1, 7)).toBe(7);
    expect(ayahsInRange(1, 1, 114, 6)).toBe(6236);
    expect(ayahsInRange(112, 1, 114, 6)).toBe(15);
    expect(ayahsInRange(2, 5, 2, 5)).toBe(1);
    expect(ayahsInRange(2, 5, 2, 4)).toBe(0);
    expect(ayahsInRange(1, 1, 1, 99)).toBe(0);
  });

  it('finds the juz of a position at and around each boundary', () => {
    expect(juzOf(1, 1)).toBe(1);
    expect(juzOf(2, 141)).toBe(1);
    expect(juzOf(2, 142)).toBe(2);
    expect(juzOf(2, 252)).toBe(2);
    expect(juzOf(2, 253)).toBe(3);
    expect(juzOf(77, 50)).toBe(29);
    expect(juzOf(78, 1)).toBe(30);
    expect(juzOf(114, 6)).toBe(30);
    for (const j of JUZ_STARTS) expect(juzOf(j.surah, j.ayah)).toBe(j.juz);
  });
});

describe('T15 percent and pace', () => {
  it('percent of the Qur\'an', () => {
    expect(percentOfQuran(0)).toBe(0);
    expect(percentOfQuran(6236)).toBe(100);
    expect(percentOfQuran(99999)).toBe(100);
    expect(percentOfQuran(564)).toBe(9);
    expect(percentOfParas([30])).toBe(9);
    expect(percentOfParas([30, 30, 99])).toBe(9); // de-duplicated, invalid ignored
    expect(ayahsInParas([1, 2])).toBe(259);
    expect(percentOfParas(Array.from({ length: 30 }, (_, i) => i + 1))).toBe(100);
  });

  it('projects a completion date from the last 30 days', () => {
    const today = parseDay('2026-11-30');
    expect(estimateCompletion(0, 0, today)).toBeNull();
    expect(estimateCompletion(6236, 100, today)).toBeNull();
    // 6236 left at 6236/30 per day => 30 days
    expect(estimateCompletion(0, 6236, today)).toBe('2026-12-30');
    expect(estimateCompletion(0, 1, today)).toBeNull(); // far beyond 40 years
  });

  it('B125: waits for enough lesson days before estimating', () => {
    const today = parseDay('2026-11-30');
    expect(estimateCompletion(0, 6236, today, 1)).toBeNull();
    expect(estimateCompletion(0, 6236, today, MIN_PACE_DAYS - 1)).toBeNull();
    expect(estimateCompletion(0, 6236, today, MIN_PACE_DAYS)).toBe('2026-12-30');
  });

  it('B125: marks the current para In progress, never downgrades a finished one', () => {
    const grid = buildParaGrid([{ para: 2, status: 'MEMORIZED' }]);
    const marked = markCurrentPara(grid, 1);
    expect(marked[0].status).toBe('IN_PROGRESS');
    expect(markCurrentPara(grid, 2)[1].status).toBe('MEMORIZED');
    expect(markCurrentPara(grid, null)).toBe(grid);
  });

  it('sums new ayahs and finds the current position / heatmap', () => {
    const e = (d: string, status: 'DONE' | 'NOT_READY' | 'ABSENT', f?: [number, number], t?: [number, number], grade?: string) => ({
      date: parseDay(d),
      status,
      fromSurah: f?.[0] ?? null,
      fromAyah: f?.[1] ?? null,
      toSurah: t?.[0] ?? null,
      toAyah: t?.[1] ?? null,
      grade,
    });
    const list = [e('2026-11-01', 'DONE', [114, 1], [114, 6], 'MUMTAZ'), e('2026-11-02', 'DONE', [113, 1], [113, 5]), e('2026-11-03', 'ABSENT'), e('2026-07-01', 'DONE', [112, 1], [112, 4])];
    expect(newAyahsBetween(list, parseDay('2026-11-01'), parseDay('2026-11-30'))).toBe(11);
    expect(currentPositionOf(list)).toEqual({ surah: 113, ayah: 5, para: 30 });
    expect(currentPositionOf([])).toBeNull();
    const heat = buildHeatmap(list, parseDay('2026-11-30'), 120);
    expect(heat.map((h) => h.date)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
    expect(heat[0].grade).toBe('MUMTAZ');
    expect(heat[1].grade).toBeUndefined();
  });

  it('always builds 30 paras', () => {
    const grid = buildParaGrid([{ para: 30, status: 'TESTED', testScore: 90 }, { para: 29, status: 'IN_PROGRESS' }]);
    expect(grid).toHaveLength(30);
    expect(grid[29]).toMatchObject({ para: 30, status: 'TESTED', testScore: 90 });
    expect(grid[28].status).toBe('IN_PROGRESS');
    expect(grid[0].status).toBe('NOT_STARTED');
  });
});

describe('T15 entry validation', () => {
  const base = { type: 'SABAQ' as const, status: 'DONE' as const };
  it('accepts a good range and rejects bad ones', () => {
    expect(entryProblem({ ...base, fromSurah: 114, fromAyah: 1, toSurah: 114, toAyah: 6 })).toBeNull();
    expect(entryProblem({ ...base, fromSurah: 2, fromAyah: 287, toSurah: 2, toAyah: 287 })).toMatch(/does not exist/);
    expect(entryProblem({ ...base, fromSurah: 3, fromAyah: 1, toSurah: 2, toAyah: 1 })).toMatch(/ends before/);
    expect(entryProblem({ ...base, fromSurah: 3, fromAyah: 1 })).toMatch(/full range/);
    expect(entryProblem({ ...base })).toMatch(/needs a from and to/);
    expect(entryProblem({ ...base, fromSurah: 1, fromAyah: 1, toSurah: 1, toAyah: 2, para: 31 })).toMatch(/Para/);
  });
  it('revision can use a para; absent needs nothing', () => {
    expect(entryProblem({ type: 'SABQI', status: 'DONE', para: 30 })).toBeNull();
    expect(entryProblem({ type: 'MANZIL', status: 'DONE' })).toMatch(/range or a para/);
    expect(entryProblem({ type: 'SABAQ', status: 'ABSENT' })).toBeNull();
    expect(entryProblem({ type: 'SABAQ', status: 'NOT_READY' })).toBeNull();
  });
});

describe('T15 settings and monthly rollup', () => {
  it('merges settings over the defaults and ignores junk', () => {
    const d = mergeConfig(undefined);
    expect(d).toMatchObject({ usesSabqi: true, usesManzil: true, defaultDirection: 'BACKWARD', notifyGuardianOnPara: true, dailySmsToGuardian: false });
    expect(d.grades.map((g) => g.key)).toEqual(['MUMTAZ', 'JAYYID_JIDDAN', 'JAYYID', 'MAQBUL', 'REPEAT']);
    const m = mergeConfig({ usesSabqi: false, defaultDirection: 'nope', grades: 'x' }, { dailySmsToGuardian: true });
    expect(m.usesSabqi).toBe(false);
    expect(m.defaultDirection).toBe('BACKWARD');
    expect(m.grades).toHaveLength(5);
    expect(m.dailySmsToGuardian).toBe(true);
  });

  it('rolls a month up', () => {
    const r = (d: string, type: 'SABAQ' | 'SABQI', status: 'DONE' | 'ABSENT', ayahs: [number, number, number, number] | null, mistakes: number, grade?: string) => ({
      date: parseDay(d),
      type,
      status,
      fromSurah: ayahs?.[0] ?? null,
      fromAyah: ayahs?.[1] ?? null,
      toSurah: ayahs?.[2] ?? null,
      toAyah: ayahs?.[3] ?? null,
      mistakes,
      grade,
    });
    const row = monthlyRow(
      [
        r('2026-11-01', 'SABAQ', 'DONE', [114, 1, 114, 6], 2, 'MUMTAZ'),
        r('2026-11-01', 'SABQI', 'DONE', null, 0, 'JAYYID'),
        r('2026-11-02', 'SABAQ', 'ABSENT', null, 0),
        r('2026-11-03', 'SABAQ', 'DONE', [113, 1, 113, 5], 4, 'MUMTAZ'),
      ],
      1,
      ['MUMTAZ', 'JAYYID', 'REPEAT'],
    );
    expect(row).toEqual({ daysPresent: 2, daysAbsent: 1, sabaqDays: 2, newAyahs: 11, parasCompleted: 1, avgMistakes: 2, grades: { MUMTAZ: 2, JAYYID: 1, REPEAT: 0 } });
  });
});
