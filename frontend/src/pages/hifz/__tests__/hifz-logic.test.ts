/**
 * Pure-logic tests for the Hifz tracker (pages/hifz/hifz.logic.ts).
 *
 * Self-running - no test runner. Run:
 *
 *   npx esbuild src/pages/hifz/__tests__/hifz-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/hifz-tests.cjs && node <tmp>/hifz-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import assert from 'node:assert/strict';
import {
  EMPTY_DRAFT, HEAT_TONE, PARA_TONE, TOTAL_AYAHS, ayahIndex, bucketHeatmap, changedEntries, clampAyah, clampPercent, countMemorized, draftProblem,
  draftsEqual, heatmapCounts, hijriLabel, isValidPosition, markAllPresent, nextPosition, normalizeParas, paraTone, prefillFromLastSabaq, todayKey,
  toDraft, validateRange, type Draft,
} from '../hifz.logic';

let passed = 0;
function test(name: string, fn: () => void) {
  try { fn(); passed += 1; } catch (e) { console.error(`FAIL: ${name}`); console.error(e); process.exit(1); }
}

// A tiny Quran: 1 (7 ayahs), 2 (286), 3 (200), 114 (6).
const S = [
  { number: 1, ayahCount: 7 },
  { number: 2, ayahCount: 286 },
  { number: 3, ayahCount: 200 },
  { number: 114, ayahCount: 6 },
];

test('total ayahs constant', () => assert.equal(TOTAL_AYAHS, 6236));

test('isValidPosition / clampAyah', () => {
  assert.equal(isValidPosition(S, 1, 7), true);
  assert.equal(isValidPosition(S, 1, 8), false);
  assert.equal(isValidPosition(S, 1, 0), false);
  assert.equal(isValidPosition(S, 99, 1), false);
  assert.equal(isValidPosition(S, null, 1), false);
  assert.equal(clampAyah(S, 1, 50), 7);
  assert.equal(clampAyah(S, 1, -3), 1);
  assert.equal(clampAyah(S, 1, 3.9), 3);
  assert.equal(clampAyah(S, 1, null), null);
});

test('ayahIndex', () => {
  assert.equal(ayahIndex(S, 1, 1), 1);
  assert.equal(ayahIndex(S, 2, 1), 8);
  assert.equal(ayahIndex(S, 3, 1), 7 + 286 + 1);
  assert.equal(ayahIndex(S, 1, 9), null);
});

test('validateRange: empty, incomplete, invalid, order, ok', () => {
  assert.deepEqual(validateRange(S, {}), { ok: true });
  assert.deepEqual(validateRange(S, { fromSurah: 1, fromAyah: 1 }), { ok: false, error: 'incomplete' });
  assert.deepEqual(validateRange(S, { fromSurah: 1, fromAyah: 1, toSurah: 1, toAyah: 99 }), { ok: false, error: 'invalid' });
  assert.deepEqual(validateRange(S, { fromSurah: 2, fromAyah: 5, toSurah: 1, toAyah: 3 }), { ok: false, error: 'order' });
  assert.deepEqual(validateRange(S, { fromSurah: 1, fromAyah: 5, toSurah: 2, toAyah: 3 }), { ok: true });
  assert.deepEqual(validateRange(S, { fromSurah: 3, fromAyah: 2, toSurah: 3, toAyah: 2 }), { ok: true });
});

test('nextPosition rolls over surahs and stops at the end', () => {
  assert.deepEqual(nextPosition(S, 1, 3), { surah: 1, ayah: 4 });
  assert.deepEqual(nextPosition(S, 1, 7), { surah: 2, ayah: 1 });
  assert.equal(nextPosition(S, 114, 6), null);
  assert.equal(nextPosition(S, 1, 99), null);
});

test('prefill "from" comes from the end of the last sabaq', () => {
  assert.deepEqual(prefillFromLastSabaq(S, { status: 'DONE', toSurah: 1, toAyah: 7 }), { surah: 2, ayah: 1 });
  assert.equal(prefillFromLastSabaq(S, null), null);
  assert.equal(prefillFromLastSabaq(S, { status: 'NOT_READY' }), null);
});

test('toDraft: saved entry and prefilled empty', () => {
  const d = toDraft({ status: 'DONE', fromSurah: 1, fromAyah: 1, toSurah: 1, toAyah: 4, mistakes: 2, grade: 'MUMTAZ', note: null });
  assert.equal(d.status, 'DONE');
  assert.equal(d.mistakes, 2);
  assert.equal(d.hesitations, 0);
  assert.equal(d.note, '');
  const e = toDraft(undefined, { surah: 2, ayah: 1 });
  assert.equal(e.status, null);
  assert.equal(e.fromSurah, 2);
  assert.equal(e.toSurah, null);
});

const keys = [
  { studentId: 'a', type: 'SABAQ' as const },
  { studentId: 'a', type: 'SABQI' as const },
  { studentId: 'b', type: 'SABAQ' as const },
];
const base = (): Record<string, Draft> => ({
  'a:SABAQ': toDraft(undefined, { surah: 2, ayah: 1 }),
  'a:SABQI': { ...EMPTY_DRAFT },
  'b:SABAQ': toDraft({ status: 'DONE', fromSurah: 1, fromAyah: 1, toSurah: 1, toAyah: 7 }),
});

test('changedEntries: untouched and prefilled-only rows are not sent', () => {
  assert.deepEqual(changedEntries(keys, base(), base()), []);
});

test('changedEntries: only the edited row is sent', () => {
  const drafts = base();
  drafts['a:SABAQ'] = { ...drafts['a:SABAQ'], status: 'DONE', toSurah: 2, toAyah: 5, mistakes: 1, grade: 'JAYYID' };
  const out = changedEntries(keys, drafts, base());
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], {
    studentId: 'a', type: 'SABAQ', status: 'DONE', fromSurah: 2, fromAyah: 1, toSurah: 2, toAyah: 5, mistakes: 1, hesitations: 0, grade: 'JAYYID',
  });
});

test('changedEntries: editing a saved row sends it; reverting does not', () => {
  const drafts = base();
  drafts['b:SABAQ'] = { ...drafts['b:SABAQ'], mistakes: 3 };
  assert.equal(changedEntries(keys, drafts, base()).length, 1);
  drafts['b:SABAQ'] = { ...drafts['b:SABAQ'], mistakes: 0 };
  assert.equal(changedEntries(keys, drafts, base()).length, 0);
});

test('changedEntries: absent / not-ready rows carry no range or counts', () => {
  const drafts = base();
  drafts['a:SABAQ'] = { ...drafts['a:SABAQ'], status: 'ABSENT', note: '  sick  ' };
  const out = changedEntries(keys, drafts, base());
  assert.deepEqual(out, [{ studentId: 'a', type: 'SABAQ', status: 'ABSENT', note: 'sick' }]);
});

test('draftsEqual ignores note whitespace', () => {
  assert.equal(draftsEqual({ ...EMPTY_DRAFT, note: 'x ' }, { ...EMPTY_DRAFT, note: 'x' }), true);
  assert.equal(draftsEqual({ ...EMPTY_DRAFT, mistakes: 1 }, EMPTY_DRAFT), false);
});

test('markAllPresent only fills blanks', () => {
  const drafts = base();
  drafts['a:SABQI'] = { ...EMPTY_DRAFT, status: 'NOT_READY' };
  const out = markAllPresent(drafts);
  assert.equal(out['a:SABAQ'].status, 'DONE');
  assert.equal(out['a:SABQI'].status, 'NOT_READY');
  assert.equal(out['b:SABAQ'].status, 'DONE');
});

test('draftProblem flags bad ranges only on Done rows', () => {
  assert.equal(draftProblem(S, { ...EMPTY_DRAFT, status: 'DONE', fromSurah: 1, fromAyah: 1 }), 'incomplete');
  assert.equal(draftProblem(S, { ...EMPTY_DRAFT, status: 'ABSENT', fromSurah: 1, fromAyah: 1 }), null);
  assert.equal(draftProblem(S, { ...EMPTY_DRAFT, status: 'DONE' }), null);
});

test('normalizeParas always gives 30 ordered cells', () => {
  const p = normalizeParas([{ para: 30, status: 'MEMORIZED' as const }, { para: 2, status: 'IN_PROGRESS' as const }]);
  assert.equal(p.length, 30);
  assert.equal(p[0].status, 'NOT_STARTED');
  assert.equal(p[1].status, 'IN_PROGRESS');
  assert.equal(p[29].status, 'MEMORIZED');
  assert.equal(normalizeParas(undefined).length, 30);
});

test('para colours: distinct per status, never white-on-orange', () => {
  const cells = Object.values(PARA_TONE).map((t) => t.cell);
  assert.equal(new Set(cells).size, 4);
  for (const c of cells) {
    assert.ok(!/text-white/.test(c));
    assert.ok(!/f57722|orange/.test(c));
  }
  assert.equal(paraTone(undefined), PARA_TONE.NOT_STARTED);
  assert.equal(paraTone('TESTED'), PARA_TONE.TESTED);
});

test('countMemorized counts memorized and tested', () => {
  assert.equal(countMemorized([{ status: 'MEMORIZED' }, { status: 'TESTED' }, { status: 'IN_PROGRESS' }, { status: 'NOT_STARTED' }]), 2);
});

test('bucketHeatmap: 120 days in week columns ending on the end date', () => {
  const weeks = bucketHeatmap([{ date: '2026-11-30', status: 'DONE' }, { date: '2026-11-29', status: 'ABSENT' }, { date: '2020-01-01', status: 'DONE' }], '2026-11-30');
  assert.ok(weeks.every((w) => w.length === 7));
  const flat = weeks.flat();
  const inRange = flat.filter((c) => c.inRange);
  assert.equal(inRange.length, 120);
  assert.equal(inRange[inRange.length - 1].date, '2026-11-30');
  assert.equal(inRange[0].date, '2026-08-03');
  assert.equal(inRange[inRange.length - 1].status, 'DONE');
  assert.equal(inRange.find((c) => c.date === '2026-11-29')?.status, 'ABSENT');
  assert.equal(inRange.filter((c) => c.status === 'DONE').length, 1);
  // Saturday start: 2026-11-28 is a Saturday, so it starts a column.
  const col = weeks.find((w) => w[0].date === '2026-11-28');
  assert.ok(col);
});

test('bucketHeatmap with no data is all NONE', () => {
  const flat = bucketHeatmap([], '2026-11-30').flat();
  assert.ok(flat.every((c) => c.status === 'NONE'));
});

test('heatmapCounts', () => {
  assert.deepEqual(heatmapCounts([{ status: 'DONE' }, { status: 'DONE' }, { status: 'ABSENT' }]), { DONE: 2, NOT_READY: 0, ABSENT: 1 });
  assert.ok(HEAT_TONE.DONE && HEAT_TONE.NONE);
});

test('todayKey is YYYY-MM-DD and time-zone aware', () => {
  const t = new Date('2026-11-30T20:00:00Z');
  assert.equal(todayKey('Asia/Dhaka', t), '2026-12-01');
  assert.equal(todayKey('UTC', t), '2026-11-30');
  assert.match(todayKey(), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(todayKey('Not/AZone', t), /^\d{4}-\d{2}-\d{2}$/);
});

test('hijriLabel never throws and returns a string or null', () => {
  const h = hijriLabel('2026-11-30');
  assert.ok(h === null || typeof h === 'string');
  if (h) assert.match(h, /14\d\d|\d{4}/);
  assert.equal(hijriLabel('garbage'), null);
});

test('clampPercent', () => {
  assert.equal(clampPercent(12.345), 12.3);
  assert.equal(clampPercent(150), 100);
  assert.equal(clampPercent(-4), 0);
  assert.equal(clampPercent(null), 0);
  assert.equal(clampPercent(NaN), 0);
});

console.log(`hifz-logic: ${passed} tests passed`);
