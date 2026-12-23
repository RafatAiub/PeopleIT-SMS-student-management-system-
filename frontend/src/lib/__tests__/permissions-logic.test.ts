/**
 * Pure-logic tests for T6 permissions (lib/permissions.ts): useCan(), the
 * route/sidebar rule (incl. elevation), and the grid editing helpers.
 *
 * Self-running, like modules-logic.test.ts — no test runner. Type-checked
 * with the app (`npx tsc --noEmit -p .`). Run it with:
 *
 *   npx esbuild src/lib/__tests__/permissions-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/permissions-tests.cjs && node <tmp>/permissions-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import {
  FEATURES,
  allowed,
  applyNavPermissions,
  can,
  canOpen,
  columnState,
  getFeature,
  isCellEditable,
  isExtra,
  normalizeRights,
  routePerm,
  rowState,
  sameRights,
  setColumn,
  setRow,
  toggleRight,
  type FeatureDefinition,
  type MyPermissions,
  type Rights,
} from '../permissions';

let passed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
  } catch (e) {
    failures.push(`✗ ${name}\n    ${(e as Error).message}`);
  }
}
function eq<T>(actual: T, expected: T, msg = '') {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg} expected ${b}, got ${a}`);
}
function ok(cond: unknown, msg = 'expected truthy') {
  if (!cond) throw new Error(msg);
}

const perms = (rights: Rights, elevated: Rights = {}, role = 'TEACHER'): MyPermissions => ({
  role,
  governed: true,
  source: 'school',
  customRole: null,
  rights,
  elevated,
  branchIds: null,
  branches: null,
});

test('catalogue mirrors the backend feature order', () => {
  eq(
    FEATURES.map((f) => f.key),
    [
      'students', 'guardians', 'staff', 'attendance', 'exams', 'admitCards', 'fees', 'feeAdjustments', 'feeDues', 'aiFeeRecovery', 'printDesigns',
      'admissions', 'notices', 'events', 'website', 'donations', 'hifz', 'coaching', 'tutorPayouts', 'classDiscussions', 'families', 'trash', 'settings', 'smsCredits', 'billing', 'reports', 'reportBuilder', 'properties',
    ],
  );
  eq(getFeature('staff')?.elevatable, false);
});

test('can(): true while loading or ungoverned; the grid decides for staff', () => {
  ok(can(undefined, 'fees', 'delete'));
  ok(can({ ...perms({}), governed: false }, 'fees', 'delete'));
  ok(can(perms({ fees: ['view'] }), 'fees'));
  ok(!can(perms({ fees: ['view'] }), 'fees', 'create'));
});

test('routePerm: longest prefix wins; self-service pages are not gated', () => {
  eq(routePerm('/students'), ['students', 'view']);
  eq(routePerm('/students/abc123'), ['students', 'view']);
  eq(routePerm('/students/admission'), ['students', 'create']);
  eq(routePerm('/admissions/tasks'), null);
  eq(routePerm('/admissions/enquiries?tab=board'), ['admissions', 'view']);
  eq(routePerm('/donations/mine'), null);
  eq(routePerm('/hifz/mine'), null);
  eq(routePerm('/hifz'), ['hifz', 'view']);
  eq(routePerm('/coaching/batches/b1'), ['coaching', 'view']);
  eq(routePerm('/coaching/tutor-pay'), ['coaching', 'view']);
  eq(routePerm('/staff/user123'), null); // Track E record page: server-gated
  eq(routePerm('/staff/roles'), ['staff', 'view']);
  eq(routePerm('/staff'), ['staff', 'view']);
  eq(routePerm('/staff-attendance/me'), null);
  eq(routePerm('/reports/builder'), ['reportBuilder', 'view']);
  eq(routePerm('/reports'), ['reports', 'view']);
  eq(routePerm('/'), null);
  eq(routePerm('/studentsX'), null);
});

test('canOpen: roles as before, narrowed by the grid, widened only by elevated rights on admin pages', () => {
  const teacher = perms({ students: ['create'] });
  ok(!canOpen('/students', undefined, 'TEACHER', teacher), 'view removed hides the list');
  ok(canOpen('/students', undefined, 'TEACHER', perms({ students: ['view'] })));
  ok(!canOpen('/admissions/enquiries', ['SUPER_ADMIN', 'ADMIN'], 'ACCOUNTANT', perms({})), 'admin page stays closed');
  const officer = perms({ admissions: ['view'] }, { admissions: ['view'] }, 'ACCOUNTANT');
  ok(canOpen('/admissions/enquiries', ['SUPER_ADMIN', 'ADMIN'], 'ACCOUNTANT', officer), 'elevated right opens it');
  ok(!canOpen('/admissions/enquiries', ['SUPER_ADMIN'], 'ACCOUNTANT', officer), 'never a super-admin-only page');
  ok(!canOpen('/users', ['SUPER_ADMIN', 'ADMIN'], 'ACCOUNTANT', perms({ staff: ['view'] })), 'a default right does not elevate');
  ok(canOpen('/admissions/tasks', ['TEACHER'], 'TEACHER', perms({})), 'self-service ignores the grid');
  ok(canOpen('/users', ['SUPER_ADMIN', 'ADMIN'], 'ADMIN', undefined), 'loading: roles decide');
  ok(!canOpen('/users', ['SUPER_ADMIN', 'ADMIN'], 'TEACHER', undefined));
  // B065: custom "Exam Controller" (Teacher + Exams: Publish + Fees: View).
  const examCtl = perms({ exams: ['view', 'create', 'edit', 'delete', 'approve'], fees: ['view'] }, { exams: ['approve'], fees: ['view'] });
  ok(canOpen('/exams', ['SUPER_ADMIN', 'ADMIN'], 'TEACHER', examCtl), 'an extra exams right opens the admin exams page');
  ok(canOpen('/fees', ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'], 'TEACHER', examCtl), 'fees view granted opens /fees');
  ok(!canOpen('/exams', ['SUPER_ADMIN', 'ADMIN'], 'TEACHER', perms({ exams: ['view'] })), 'default exams rights alone do not');
  ok(!canOpen('/fees', ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'], 'TEACHER', perms({ exams: ['view'] }, { exams: ['approve'] })), 'no fees right, no fees page');
});

test('applyNavPermissions drops closed links and empty categories, keeps elevated ones', () => {
  type E = { kind: 'link'; to: string; roles?: readonly string[] } | { kind: 'category'; label: string; children: { to: string; roles?: readonly string[] }[] };
  const entries: E[] = [
    { kind: 'link', to: '/' },
    { kind: 'link', to: '/notices', roles: ['ADMIN', 'TEACHER'] },
    { kind: 'category', label: 'Admissions', children: [{ to: '/admissions/enquiries', roles: ['SUPER_ADMIN', 'ADMIN'] }] },
    { kind: 'category', label: 'Fees', children: [{ to: '/fees', roles: ['ADMIN', 'ACCOUNTANT'] }] },
  ];
  const out = applyNavPermissions(entries, 'TEACHER', perms({ admissions: ['view'] }, { admissions: ['view'] }));
  eq(out.map((e) => (e.kind === 'link' ? e.to : e.label)), ['/', 'Admissions']);
  const cat = out[1] as Extract<E, { kind: 'category' }>;
  eq(cat.children[0].roles, undefined, 'elevated child loses its role list');
  eq(applyNavPermissions(entries, 'ADMIN', { ...perms({}), governed: false }), entries, 'ungoverned: untouched');
});

test('grid helpers: toggle, rows, columns, tri-state, extras and locked cells', () => {
  const students = getFeature('students') as FeatureDefinition;
  const staff = getFeature('staff') as FeatureDefinition;
  const defaults: Rights = { students: ['view'], staff: ['view'] };
  let r: Rights = { students: ['view'] };
  r = toggleRight(r, 'students', 'edit', true);
  eq(r.students, ['view', 'edit']);
  eq(rowState(r, students, defaults), 'some');
  r = setRow(r, students, true, defaults);
  eq(r.students, ['view', 'create', 'edit', 'delete', 'approve']);
  eq(rowState(r, students, defaults), 'all');
  ok(isExtra(defaults, 'students', 'delete', r));
  ok(!isExtra(defaults, 'students', 'view', r));
  // staff can only keep what the default has
  ok(isCellEditable(staff, 'view', defaults));
  ok(!isCellEditable(staff, 'create', defaults));
  eq(setRow({}, staff, true, defaults).staff, ['view']);
  const feats = [students, staff];
  eq(columnState({}, feats, 'create', defaults), 'none');
  const withCol = setColumn({}, feats, 'create', true, defaults);
  eq(withCol, { students: ['create'] }, 'locked staff.create is skipped');
  eq(columnState(withCol, feats, 'create', defaults), 'all');
  ok(!isCellEditable(getFeature('reports') as FeatureDefinition, 'delete', {}), 'action not in feature');
});

test('normalize / compare', () => {
  eq(normalizeRights({ students: ['edit', 'view', 'view'], nope: ['view'] } as Rights), { students: ['view', 'edit'] });
  ok(sameRights({ fees: ['create', 'view'] }, { fees: ['view', 'create'] }));
  ok(!sameRights({ fees: ['view'] }, {}));
});

test('new P1-P5 pages map to their grid rows', () => {
  eq(routePerm('/fees/collect'), ['fees', 'approve']);
  eq(routePerm('/fees/dues'), ['feeDues', 'view']);
  eq(routePerm('/fees/reports'), ['feeDues', 'export']);
  eq(routePerm('/fees/transactions'), ['fees', 'view']);
  eq(routePerm('/sms/receipt/abc'), ['smsCredits', 'view']);
  eq(routePerm('/billing/invoices/x/print'), ['billing', 'view']);
  const acct = perms({ fees: ['view'], feeDues: ['view'] }, { smsCredits: ['view'] }, 'ACCOUNTANT');
  ok(!canOpen('/fees/collect', ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'], 'ACCOUNTANT', acct), 'collect needs fees.approve');
  ok(canOpen('/fees/dues', ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT'], 'ACCOUNTANT', acct));
  ok(!canOpen('/fees/reports', ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT'], 'ACCOUNTANT', acct), 'reports need feeDues.export');
  ok(canOpen('/sms', ['ADMIN'], 'ACCOUNTANT', { ...acct, rights: { ...acct.rights, smsCredits: ['view'] } }), 'elevated into SMS credits');
  ok(!canOpen('/billing', ['ADMIN'], 'ACCOUNTANT', acct), 'billing not granted');
});

test('allowed(): role-gated buttons narrowed and elevated by the grid', () => {
  const ACT = ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'];
  ok(allowed(undefined, 'ACCOUNTANT', ACT, 'feeDues', 'create'), 'loading keeps the role rule');
  ok(!allowed(undefined, 'TEACHER', ACT, 'feeDues', 'create'));
  ok(allowed({ ...perms({}), governed: false, role: 'ADMIN' }, 'ADMIN', ACT, 'feeDues', 'create'), 'admin always');
  ok(!allowed(perms({ feeDues: ['view'] }, {}, 'ACCOUNTANT'), 'ACCOUNTANT', new Set(ACT), 'feeDues', 'create'), 'removed right hides');
  ok(allowed(perms({ feeDues: ['view', 'create'] }, {}, 'ACCOUNTANT'), 'ACCOUNTANT', ACT, 'feeDues', 'create'));
  const mgmt = perms({ feeDues: ['view', 'create'] }, { feeDues: ['create'] }, 'MANAGEMENT');
  ok(allowed(mgmt, 'MANAGEMENT', ACT, 'feeDues', 'create'), 'elevated where ADMIN is allowed');
  ok(!allowed(mgmt, 'MANAGEMENT', ['GUARDIAN'], 'feeDues', 'create'), 'never opens non-admin lists');
});

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} failed, ${passed} passed`);
  (globalThis as { process?: { exit(code: number): void } }).process?.exit(1);
} else {
  console.log(`permissions-logic: ${passed} tests passed`);
}
