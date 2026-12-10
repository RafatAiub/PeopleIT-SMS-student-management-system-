import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/AppError';
import { getAccess, invalidateAccess, type Access } from './permissions.access';
import {
  FEATURES,
  RIGHT_ACTIONS,
  STAFF_ROLES,
  allRights,
  diffRights,
  isAllPowerful,
  isBeyondDefault,
  isElevatable,
  isStaffRole,
  normalizeRights,
  sameRights,
  sanitizeRights,
  systemDefault,
  isLegacyDefault,
  type Rights,
} from './permissions.catalog';
import type { CreateCustomRoleDtoType, PutUserAccessDtoType, UpdateCustomRoleDtoType } from './permissions.dto';

// =============================================================================
// T6 permission editor — role grids, custom roles and per-user access
// (custom role + branch limit). ADMIN only (routes). Every change is
// audit-logged with a before/after diff and drops the access cache.
// =============================================================================

export interface Ctx {
  institutionId: string;
  userId: string;
}

async function audit(ctx: Ctx, action: string, resource: string, resourceId: string | null, metadata: Record<string, unknown>) {
  await prisma.auditLog.create({
    data: {
      institutionId: ctx.institutionId,
      userId: ctx.userId,
      action,
      resource,
      resourceId,
      metadata: metadata as Prisma.InputJsonValue,
    },
  });
}

async function schoolGrid(institutionId: string, role: string): Promise<{ rights: Rights; customized: boolean }> {
  const row = await prisma.roleRights.findUnique({
    where: { institutionId_role: { institutionId, role: role as UserRole } },
    select: { rights: true },
  });
  // B061: a grid saved as an old default resolves to today's default.
  if (!row || isLegacyDefault(role, normalizeRights(row.rights))) return { rights: systemDefault(role), customized: false };
  return { rights: normalizeRights(row.rights), customized: true };
}

// ── /me/permissions ─────────────────────────────────────────────────────────

export async function myPermissions(access: Access) {
  const branches = access.branchIds
    ? await prisma.branch.findMany({
        where: { institutionId: access.institutionId, id: { in: access.branchIds } },
        select: { id: true, name: true, nameBn: true, isActive: true },
        orderBy: { name: 'asc' },
      })
    : null;
  return {
    role: access.role,
    governed: access.governed,
    source: access.source,
    customRole: access.customRole,
    rights: access.rights,
    // Rights beyond the role's system default: they also open pages that
    // only ADMIN could use before (mirrors requireRole elevation).
    elevated: access.governed ? elevatedRights(access.role, access.rights) : {},
    branchIds: access.branchIds,
    branches,
  };
}

function elevatedRights(role: string, rights: Rights): Rights {
  const out: Rights = {};
  for (const f of FEATURES) {
    const list = (rights[f.key] ?? []).filter((a) => isElevatable(f.key) && isBeyondDefault(role, f.key, a));
    if (list.length) out[f.key] = list;
  }
  return out;
}

export async function myPermissionsFor(userId: string, institutionId: string, role: string) {
  return myPermissions(await getAccess(userId, institutionId, role));
}

// ── Catalogue + roles overview ──────────────────────────────────────────────

export function catalog() {
  return {
    actions: RIGHT_ACTIONS,
    features: FEATURES.map((f) => ({ ...f, elevatable: isElevatable(f.key) })),
    staffRoles: STAFF_ROLES,
  };
}

export async function listRoles(institutionId: string) {
  const [rows, custom, counts] = await Promise.all([
    prisma.roleRights.findMany({ where: { institutionId }, select: { role: true, rights: true, updatedAt: true } }),
    prisma.customRole.findMany({
      where: { institutionId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        nameBn: true,
        description: true,
        baseRole: true,
        rights: true,
        updatedAt: true,
        _count: { select: { users: true } },
      },
    }),
    prisma.user.groupBy({ by: ['role'], where: { institutionId, role: { in: [...STAFF_ROLES] } }, _count: { _all: true } }),
  ]);
  const byRole = new Map(rows.map((r) => [r.role as string, r]));
  const countOf = new Map(counts.map((c) => [c.role as string, c._count._all]));
  return {
    admin: { role: UserRole.ADMIN, rights: allRights() },
    builtIn: STAFF_ROLES.map((role) => {
      const row = byRole.get(role);
      return {
        role,
        rights: row && !isLegacyDefault(role, normalizeRights(row.rights)) ? normalizeRights(row.rights) : systemDefault(role),
        defaults: systemDefault(role),
        customized: !!row,
        updatedAt: row?.updatedAt ?? null,
        userCount: countOf.get(role) ?? 0,
      };
    }),
    custom: custom.map(({ _count, rights, ...r }) => ({ ...r, rights: normalizeRights(rights), defaults: systemDefault(r.baseRole), userCount: _count.users })),
  };
}

// ── Built-in staff role grids ───────────────────────────────────────────────

function assertEditableRole(role: string) {
  if (!isStaffRole(role)) throw new ValidationError('Only staff roles can be edited. ADMIN always has every right.');
}

export async function putRoleRights(ctx: Ctx, role: string, input: unknown) {
  assertEditableRole(role);
  const before = await schoolGrid(ctx.institutionId, role);
  const rights = sanitizeRights(role, input);
  if (sameRights(rights, systemDefault(role))) {
    // Identical to the system default: keep no row, so the role follows the default.
    await prisma.roleRights.deleteMany({ where: { institutionId: ctx.institutionId, role: role as UserRole } });
  } else {
    await prisma.roleRights.upsert({
      where: { institutionId_role: { institutionId: ctx.institutionId, role: role as UserRole } },
      create: { institutionId: ctx.institutionId, role: role as UserRole, rights: rights as Prisma.InputJsonValue, updatedByUserId: ctx.userId },
      update: { rights: rights as Prisma.InputJsonValue, updatedByUserId: ctx.userId },
    });
  }
  invalidateAccess(ctx.institutionId);
  await audit(ctx, 'ROLE_RIGHTS_UPDATE', 'RoleRights', role, { role, changes: diffRights(before.rights, rights), rights });
  return { role, rights, customized: !sameRights(rights, systemDefault(role)) };
}

export async function resetRoleRights(ctx: Ctx, role: string) {
  assertEditableRole(role);
  const before = await schoolGrid(ctx.institutionId, role);
  await prisma.roleRights.deleteMany({ where: { institutionId: ctx.institutionId, role: role as UserRole } });
  invalidateAccess(ctx.institutionId);
  const rights = systemDefault(role);
  await audit(ctx, 'ROLE_RIGHTS_RESET', 'RoleRights', role, { role, changes: diffRights(before.rights, rights) });
  return { role, rights, customized: false };
}

// ── Custom roles ────────────────────────────────────────────────────────────

async function findCustom(institutionId: string, id: string) {
  const role = await prisma.customRole.findFirst({ where: { id, institutionId }, include: { _count: { select: { users: true } } } });
  if (!role) throw new NotFoundError('Role not found');
  return role;
}

async function assertNameFree(institutionId: string, name: string, exceptId?: string) {
  const clash = await prisma.customRole.findFirst({
    where: { institutionId, name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw new ConflictError(`A role named '${name}' already exists`);
}

export async function createCustomRole(ctx: Ctx, data: CreateCustomRoleDtoType) {
  await assertNameFree(ctx.institutionId, data.name);
  const start = data.rights ?? (await schoolGrid(ctx.institutionId, data.baseRole)).rights;
  const rights = sanitizeRights(data.baseRole, start);
  const created = await prisma.customRole.create({
    data: {
      institutionId: ctx.institutionId,
      name: data.name,
      nameBn: data.nameBn ?? null,
      description: data.description ?? null,
      baseRole: data.baseRole as UserRole,
      rights: rights as Prisma.InputJsonValue,
      createdByUserId: ctx.userId,
    },
  });
  invalidateAccess(ctx.institutionId);
  await audit(ctx, 'CUSTOM_ROLE_CREATE', 'CustomRole', created.id, { name: created.name, baseRole: created.baseRole, rights });
  return { ...created, rights, defaults: systemDefault(created.baseRole), userCount: 0 };
}

export async function updateCustomRole(ctx: Ctx, id: string, data: UpdateCustomRoleDtoType) {
  const existing = await findCustom(ctx.institutionId, id);
  if (data.name !== undefined && data.name.toLowerCase() !== existing.name.toLowerCase()) await assertNameFree(ctx.institutionId, data.name, id);
  const baseRole = data.baseRole ?? existing.baseRole;
  if (baseRole !== existing.baseRole && existing._count.users > 0) {
    throw new ConflictError(`This role is assigned to ${existing._count.users} user(s) — remove it from them before changing its base role`);
  }
  const before = normalizeRights(existing.rights);
  const rights = sanitizeRights(baseRole, data.rights ?? before);
  const updated = await prisma.customRole.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.nameBn !== undefined ? { nameBn: data.nameBn } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      baseRole: baseRole as UserRole,
      rights: rights as Prisma.InputJsonValue,
    },
  });
  invalidateAccess(ctx.institutionId);
  await audit(ctx, 'CUSTOM_ROLE_UPDATE', 'CustomRole', id, {
    name: updated.name,
    ...(baseRole !== existing.baseRole ? { baseRole: { from: existing.baseRole, to: baseRole } } : {}),
    ...(data.name !== undefined && data.name !== existing.name ? { renamed: { from: existing.name, to: data.name } } : {}),
    changes: diffRights(before, rights),
  });
  return { ...updated, rights, defaults: systemDefault(updated.baseRole), userCount: existing._count.users };
}

export async function deleteCustomRole(ctx: Ctx, id: string) {
  const existing = await findCustom(ctx.institutionId, id);
  const users = await prisma.user.findMany({ where: { institutionId: ctx.institutionId, customRoleId: id }, select: { id: true } });
  await prisma.$transaction([
    prisma.user.updateMany({ where: { institutionId: ctx.institutionId, customRoleId: id }, data: { customRoleId: null } }),
    prisma.customRole.delete({ where: { id } }),
  ]);
  invalidateAccess(ctx.institutionId);
  await audit(ctx, 'CUSTOM_ROLE_DELETE', 'CustomRole', id, { name: existing.name, baseRole: existing.baseRole, unassignedUserIds: users.map((u) => u.id) });
  return { id, unassigned: users.length };
}

// ── Per-user access: custom role + branch limit ─────────────────────────────

async function findUser(institutionId: string, userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, institutionId },
    select: { id: true, role: true, firstName: true, lastName: true, customRoleId: true, scopedBranches: { select: { branchId: true } } },
  });
  if (!user) throw new NotFoundError('User not found');
  return user;
}

function accessView(user: Awaited<ReturnType<typeof findUser>>) {
  return {
    userId: user.id,
    role: user.role,
    eligible: isStaffRole(user.role),
    customRoleId: user.customRoleId,
    branchIds: user.scopedBranches.map((b) => b.branchId).sort(),
  };
}

export async function getUserAccess(ctx: Ctx, userId: string) {
  return accessView(await findUser(ctx.institutionId, userId));
}

export async function putUserAccess(ctx: Ctx, userId: string, data: PutUserAccessDtoType) {
  const user = await findUser(ctx.institutionId, userId);
  const before = accessView(user);
  const staff = isStaffRole(user.role);

  if (data.customRoleId) {
    if (!staff) throw new ValidationError('Custom roles can only be given to staff users (not admins, students or guardians).');
    const role = await prisma.customRole.findFirst({ where: { id: data.customRoleId, institutionId: ctx.institutionId }, select: { baseRole: true, name: true } });
    if (!role) throw new ValidationError('Unknown role');
    if (role.baseRole !== user.role) {
      throw new ValidationError(`"${role.name}" is based on ${role.baseRole}; this user is ${user.role}.`);
    }
  }

  let branchIds: string[] | undefined;
  if (data.branchIds !== undefined) {
    branchIds = [...new Set(data.branchIds)].sort();
    if (branchIds.length && (!staff || isAllPowerful(user.role))) {
      throw new ValidationError('Only staff users can be limited to branches. Admins always see every branch.');
    }
    if (branchIds.length) {
      const found = await prisma.branch.count({ where: { institutionId: ctx.institutionId, id: { in: branchIds } } });
      if (found !== branchIds.length) throw new ValidationError('Unknown branch');
    }
  }

  await prisma.$transaction(async (tx) => {
    if (data.customRoleId !== undefined) {
      await tx.user.updateMany({ where: { id: userId, institutionId: ctx.institutionId }, data: { customRoleId: data.customRoleId } });
    }
    if (branchIds !== undefined) {
      await tx.userBranch.deleteMany({ where: { userId, institutionId: ctx.institutionId } });
      if (branchIds.length) {
        await tx.userBranch.createMany({ data: branchIds.map((branchId) => ({ userId, branchId, institutionId: ctx.institutionId })) });
      }
    }
  });
  invalidateAccess(ctx.institutionId);
  const after = accessView(await findUser(ctx.institutionId, userId));
  await audit(ctx, 'USER_ACCESS_UPDATE', 'User', userId, {
    user: `${user.firstName} ${user.lastName}`.trim(),
    ...(before.customRoleId !== after.customRoleId ? { customRole: { from: before.customRoleId, to: after.customRoleId } } : {}),
    ...(before.branchIds.join() !== after.branchIds.join() ? { branches: { from: before.branchIds, to: after.branchIds } } : {}),
  });
  return after;
}

/** Users with a custom role or a branch limit (for the Users list chips). */
export async function listAssignments(ctx: Ctx) {
  const users = await prisma.user.findMany({
    where: { institutionId: ctx.institutionId, OR: [{ customRoleId: { not: null } }, { scopedBranches: { some: {} } }] },
    select: { id: true, customRoleId: true, scopedBranches: { select: { branchId: true } } },
  });
  return users.map((u) => ({ userId: u.id, customRoleId: u.customRoleId, branchIds: u.scopedBranches.map((b) => b.branchId).sort() }));
}
