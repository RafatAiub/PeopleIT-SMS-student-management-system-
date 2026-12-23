/**
 * Pure-logic tests for the super admin page allowlist (lib/superAdminPaths.ts).
 * Self-running, no test runner. Run it with:
 *
 *   npx esbuild src/lib/__tests__/superAdminPaths.test.ts --bundle --platform=node --outfile=<tmp>/sa.cjs && node <tmp>/sa.cjs
 *
 * Exits non-zero on the first failure.
 */
import { isSuperAdminPath } from '../superAdminPaths';

let passed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try { fn(); passed += 1; } catch (e) { failures.push(`x ${name}\n    ${(e as Error).message}`); }
}
function eq(a: unknown, b: unknown, msg: string) {
  if (a !== b) throw new Error(`${msg}: expected ${String(b)}, got ${String(a)}`);
}

test('platform pages are allowed', () => {
  for (const p of ['/', '/users', '/super-admin/institutions', '/super-admin/billing', '/super-admin/usage', '/super-admin/support', '/super-admin/school-groups', '/settings', '/help', '/help/whats-new', '/ai/settings', '/ai/usage', '/school-groups']) {
    eq(isSuperAdminPath(p), true, p);
  }
});

test('school day-to-day pages are not (audit 2026-12-23: "/" used to allow everything)', () => {
  for (const p of ['/students', '/fees/collect', '/attendance', '/exams', '/teacher', '/ai/fee-recovery', '/analytics', '/super-adminx', '/usersx', '/settingsx', '/settings/properties', '/settings/trash', '/settings/custom-fields']) {
    eq(isSuperAdminPath(p), false, p);
  }
});

test('trailing slash and sub-paths of allowed pages', () => {
  eq(isSuperAdminPath('/users/'), true, '/users/');
  eq(isSuperAdminPath('/super-admin/billing/'), true, 'billing/');
});

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`superAdminPaths: ${passed} tests passed`);
