/**
 * Pure-logic tests for the phone bottom bar (components/Layout/mobileNav.logic.ts).
 *
 * Self-running — no test runner. Run:
 *   npx esbuild src/components/Layout/__tests__/mobile-nav-logic.test.ts --bundle --platform=node \
 *     --alias:@=./src --outfile=<tmp>/mobile-nav-tests.cjs && node <tmp>/mobile-nav-tests.cjs
 */
import { activeTabIndex, pickBottomTabs, absentPromptText } from '../mobileNav.logic';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL: ${name}`);
    process.exit(1);
  }
  passed++;
}
const paths = (tabs: { to: string }[]) => tabs.map((t) => t.to).join(',');

// ── Tab choice per role (everything allowed) ────────────────────────────────
const ALL = [
  '/', '/attendance', '/fees/collect', '/fees', '/fees/dues', '/students', '/results', '/notices', '/messages',
  '/library', '/transport', '/reports', '/analytics', '/super-admin/institutions', '/super-admin/applications',
  '/super-admin/billing', '/timetables', '/family/mine', '/lectures',
];
check('admin: home, attendance, fees', paths(pickBottomTabs('ADMIN', ALL)) === '/,/attendance,/fees/collect');
check('teacher: home, attendance, marks', paths(pickBottomTabs('TEACHER', ALL)) === '/,/attendance,/results');
check('accountant: home, collect, dues', paths(pickBottomTabs('ACCOUNTANT', ALL)) === '/,/fees/collect,/fees/dues');
check('student: home, fees, results', paths(pickBottomTabs('STUDENT', ALL)) === '/,/fees,/results');
check('guardian: home, fees, results', paths(pickBottomTabs('GUARDIAN', ALL)) === '/,/fees,/results');
check('librarian gets library first', pickBottomTabs('LIBRARIAN', ALL)[1].to === '/library');
check('super admin gets schools', pickBottomTabs('SUPER_ADMIN', ALL)[1].to === '/super-admin/institutions');
check('never more than 3 tabs (+ More)', pickBottomTabs('ADMIN', ALL).length === 3);
check('unknown role → home only', paths(pickBottomTabs(undefined, ALL)) === '/');

// ── Module switches / permissions remove a tab; a backup fills the gap ──────
const noAttendance = ALL.filter((p) => p !== '/attendance');
check('teacher without attendance right: backup fills in', paths(pickBottomTabs('TEACHER', noAttendance)) === '/,/results,/notices');
check('admin without fees: students backs up', paths(pickBottomTabs('ADMIN', ALL.filter((p) => !p.startsWith('/fees')))) === '/,/attendance,/students');
check('nothing allowed but home → home only', paths(pickBottomTabs('TEACHER', ['/'])) === '/');
check('home always present even if missing from list', pickBottomTabs('TEACHER', ['/attendance'])[0].to === '/');
check('accepts a Set', pickBottomTabs('ADMIN', new Set(ALL)).length === 3);

// ── Plan locks keep the tab but mark it ─────────────────────────────────────
const lockFees = (to: string) => to.startsWith('/fees') || to.startsWith('/results');
const adminLocked = pickBottomTabs('ADMIN', ALL, lockFees);
check('locked fee tab is kept', adminLocked[2].to === '/fees/collect' && adminLocked[2].locked === true);
check('unlocked tab is not marked', adminLocked[1].locked === false);
check('home is never locked', adminLocked[0].locked === false);

// ── Active tab ──────────────────────────────────────────────────────────────
// Active-tab checks use a 4-tab list built by hand (invoices at /fees).
const acc = [...pickBottomTabs('ACCOUNTANT', ALL), { to: '/fees' }];
check('home active only on /', activeTabIndex(acc, '/') === 0 && activeTabIndex(acc, '/foo') === -1);
check('exact path', activeTabIndex(acc, '/fees/dues') === 2);
check('longest prefix wins over /fees', activeTabIndex(acc, '/fees/dues/settings') === 2);
check('/fees/abc falls back to /fees', activeTabIndex(acc, '/fees/abc') === 3);
check('query string ignored', activeTabIndex(acc, '/fees/collect?x=1') === 1);
check('trailing slash ignored', activeTabIndex(acc, '/fees/collect/') === 1);
check('no partial word match', activeTabIndex(pickBottomTabs('ADMIN', ALL), '/students-x') === -1);

// ── Absent prompt wording helper ───────────────────────────────────────────
check('absent prompt: none → null', absentPromptText(0) === null);
check('absent prompt: one', absentPromptText(1)?.key === '{n} absent today — send SMS to their parents?' && absentPromptText(1)?.n === 1);

console.log(`mobile-nav-logic: ${passed} checks passed`);
