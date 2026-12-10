import { UserRole } from '@prisma/client';

// =============================================================================
// B062/B063 — which login a new staff member gets.
//
// The job title (HR "Role", Staff Management designation) decides:
//   teacher / lecturer / instructor / tutor / ustadh / hafiz   → TEACHER
//   librarian                                                  → LIBRARIAN
//   accountant / cashier / bursar                              → ACCOUNTANT
//   transport officer / transport manager                      → TRANSPORT_OFFICER
//   anything else (support staff, guard, cleaner, IT, driver…) → no login
//
// An explicit `loginRole` from the form wins, but only one of the four staff
// roles above or NONE. ADMIN and MANAGEMENT are never granted from here: an
// administrator must give them on the Users page, on purpose.
// =============================================================================

export const GRANTABLE_STAFF_LOGIN_ROLES = ['TEACHER', 'LIBRARIAN', 'ACCOUNTANT', 'TRANSPORT_OFFICER'] as const;
export type StaffLoginRole = (typeof GRANTABLE_STAFF_LOGIN_ROLES)[number];
export type StaffLoginChoice = StaffLoginRole | 'NONE';

export function loginRoleForTitle(title: string | null | undefined): StaffLoginRole | null {
  const t = (title ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!t) return null;
  if ((GRANTABLE_STAFF_LOGIN_ROLES as readonly string[]).includes(t.toUpperCase().replace(/ /g, '_'))) {
    return t.toUpperCase().replace(/ /g, '_') as StaffLoginRole;
  }
  if (/\b(teacher|lecturer|instructor|tutor|ustadh|ustad|ustaz|hafiz|muallim|moulana|maulana|shikkhok|শিক্ষক)\b/.test(t) || t.includes('শিক্ষক')) return UserRole.TEACHER as StaffLoginRole;
  if (/librar/.test(t) || t.includes('গ্রন্থাগারিক')) return UserRole.LIBRARIAN as StaffLoginRole;
  if (/\b(accountant|accounts|cashier|bursar)\b/.test(t) || t.includes('হিসাবরক্ষক')) return UserRole.ACCOUNTANT as StaffLoginRole;
  if (/\btransport (officer|manager|in.?charge)\b/.test(t)) return UserRole.TRANSPORT_OFFICER as StaffLoginRole;
  return null;
}

/** Resolves the form's explicit choice (if any) or the title rule. null ⇒ no login. */
export function resolveStaffLoginRole(explicit: StaffLoginChoice | null | undefined, title: string | null | undefined): StaffLoginRole | null {
  if (explicit === 'NONE') return null;
  if (explicit && (GRANTABLE_STAFF_LOGIN_ROLES as readonly string[]).includes(explicit)) return explicit;
  return loginRoleForTitle(title);
}

/**
 * A staff member without a login still needs a User row (StaffProfile.userId
 * is required). It is created switched off — it cannot sign in — with the
 * least-privileged staff role, so turning it on later is a deliberate admin
 * step on the Users page (where the real role is chosen).
 */
export const NO_LOGIN_PLACEHOLDER_ROLE: UserRole = UserRole.TRANSPORT_OFFICER;
