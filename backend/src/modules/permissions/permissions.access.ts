import { UserRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { allRights, isAllPowerful, isLegacyDefault, isStaffRole, normalizeRights, systemDefault, type Rights } from './permissions.catalog';

// =============================================================================
// T6 effective access of one user in one school, cached in memory.
//
//   rights   — ADMIN/SUPER_ADMIN: everything. Staff: the custom role's grid
//              when one is assigned (and still matches the user's role), else
//              the school's grid for the base role, else its system default.
//              STUDENT/GUARDIAN: not governed (their routes keep their own
//              role checks).
//   branchIds — staff (not ADMIN) with UserBranch rows: those branches.
//              null ⇒ every branch.
//
// Cache: 30 s TTL per user, plus a per-school version bumped on every role,
// grid, assignment or branch change (invalidateAccess). The TTL bounds how
// long another server process can serve a stale grid.
// =============================================================================

export interface Access {
  userId: string;
  institutionId: string;
  role: string;
  /** Rights come from a grid (staff roles). */
  governed: boolean;
  customRole: { id: string; name: string; nameBn: string | null } | null;
  /** Grid source, for the UI: 'all' | 'custom' | 'school' | 'default' | 'none'. */
  source: 'all' | 'custom' | 'school' | 'default' | 'none';
  rights: Rights;
  branchIds: string[] | null;
}

export const ACCESS_TTL_MS = 30_000;
const MAX_ENTRIES = 5000;

interface Entry {
  access: Access;
  at: number;
  version: number;
}

const cache = new Map<string, Entry>();
const versions = new Map<string, number>();

const keyOf = (institutionId: string, userId: string, role: string) => `${institutionId}:${userId}:${role}`;

export function invalidateAccess(institutionId: string): void {
  versions.set(institutionId, (versions.get(institutionId) ?? 0) + 1);
  for (const k of cache.keys()) if (k.startsWith(`${institutionId}:`)) cache.delete(k);
}

/** Tests: drop everything. */
export function clearAccessCache(): void {
  cache.clear();
  versions.clear();
}

/** Access without any DB rows: ADMIN everything, staff their system default, nobody branch-limited. */
export function defaultAccess(userId: string, institutionId: string, role: string): Access {
  const base = { userId, institutionId, role, customRole: null, branchIds: null };
  if (isAllPowerful(role)) return { ...base, governed: false, source: 'all', rights: allRights() };
  if (!isStaffRole(role)) return { ...base, governed: false, source: 'none', rights: {} };
  return { ...base, governed: true, source: 'default', rights: systemDefault(role) };
}

async function load(userId: string, institutionId: string, role: string): Promise<Access> {
  const base = { userId, institutionId, role, customRole: null, branchIds: null };
  if (isAllPowerful(role)) return { ...base, governed: false, source: 'all', rights: allRights() };
  if (!isStaffRole(role)) return { ...base, governed: false, source: 'none', rights: {} };

  const [user, links] = await Promise.all([
    prisma.user.findFirst({
      where: { id: userId, institutionId },
      select: { customRole: { select: { id: true, name: true, nameBn: true, baseRole: true, rights: true, institutionId: true } } },
    }),
    prisma.userBranch.findMany({ where: { userId, institutionId }, select: { branchId: true } }),
  ]);
  const branchIds = links.length ? links.map((l) => l.branchId).sort() : null;

  const cr = user?.customRole;
  if (cr && cr.institutionId === institutionId && cr.baseRole === role) {
    return {
      ...base,
      governed: true,
      customRole: { id: cr.id, name: cr.name, nameBn: cr.nameBn },
      source: 'custom',
      rights: normalizeRights(cr.rights),
      branchIds,
    };
  }
  const row = await prisma.roleRights.findUnique({
    where: { institutionId_role: { institutionId, role: role as UserRole } },
    select: { rights: true },
  });
  if (row) {
    const stored = normalizeRights(row.rights);
    // B061: a grid saved as the old default was never customised — use today's.
    if (isLegacyDefault(role, stored)) return { ...base, governed: true, source: 'default', rights: systemDefault(role), branchIds };
    return { ...base, governed: true, source: 'school', rights: stored, branchIds };
  }
  return { ...base, governed: true, source: 'default', rights: systemDefault(role), branchIds };
}

export async function getAccess(userId: string, institutionId: string, role: string): Promise<Access> {
  const key = keyOf(institutionId, userId, role);
  const version = versions.get(institutionId) ?? 0;
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && hit.version === version && now - hit.at < ACCESS_TTL_MS) return hit.access;
  const access = await load(userId, institutionId, role);
  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(key, { access, at: now, version });
  return access;
}
