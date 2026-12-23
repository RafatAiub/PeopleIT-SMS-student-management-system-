// Pages a super admin may open outside a support session. Everything else is a
// school's day-to-day page that needs a selected school, so App.tsx sends them home.
// Exact pages match themselves and their sub-paths ("/help" → "/help/whats-new");
// "/" matches only itself (audit 2026-12-23: a startsWith('/') check let every page through).
const SUPER_ADMIN_PAGES = ['/users', '/help', '/ai/settings', '/ai/usage', '/school-groups'];
// Only the settings page itself (personal tabs); /settings/properties, /settings/trash … are per school.
const SUPER_ADMIN_EXACT = ['/', '', '/settings'];
const SUPER_ADMIN_PREFIX = '/super-admin/';

export function isSuperAdminPath(pathname: string): boolean {
  if (SUPER_ADMIN_EXACT.includes(pathname)) return true;
  if (pathname.startsWith(SUPER_ADMIN_PREFIX)) return true;
  return SUPER_ADMIN_PAGES.some((p) => pathname === p || pathname.startsWith(p + '/'));
}
