import { UserRole } from '@prisma/client';
import { prisma } from '../../../config/prisma';
import { ValidationError } from '../../../utils/AppError';
import { getAccess, type Access } from '../../permissions/permissions.access';
import { isModuleEnabled } from '../../institution/modules.service';
import { canUseSource, viewerHas, type Viewer } from './builder.logic';
import { SOURCE_KEYS, SOURCES, customKeyOf, type SourceKey } from './sources';

// =============================================================================
// Report builder — who may use what (DB-backed helpers shared by the builder
// service, saved views, schedules and the schedule runner).
// =============================================================================

export const viewerOf = (access: Pick<Access, 'role' | 'governed' | 'rights'>): Viewer => ({
  role: access.role,
  governed: access.governed,
  rights: access.rights,
});

export async function viewerFor(userId: string, institutionId: string, role: string): Promise<{ viewer: Viewer; access: Access }> {
  const access = await getAccess(userId, institutionId, role);
  return { viewer: viewerOf(access), access };
}

/**
 * `custom:<source>` saved-view keys this user may open: the module is on,
 * they hold reportBuilder.view, and the source's own view right.
 */
export async function customKeysFor(institutionId: string, requester: { sub: string; role: string }): Promise<string[]> {
  if (requester.role === UserRole.STUDENT || requester.role === UserRole.GUARDIAN) return [];
  if (!(await isModuleEnabled(institutionId, 'report_builder'))) return [];
  const { viewer } = await viewerFor(requester.sub, institutionId, requester.role);
  if (!viewerHas(viewer, 'reportBuilder', 'view')) return [];
  return SOURCE_KEYS.filter((s) => canUseSource(viewer, s)).map(customKeyOf);
}

const NON_STAFF: UserRole[] = [UserRole.STUDENT, UserRole.GUARDIAN];

/** Active staff of the school (with an email) who hold the source's view right. */
export async function permittedRecipients(institutionId: string, source: SourceKey) {
  const users = await prisma.user.findMany({
    where: { institutionId, isActive: true, deletedAt: null, role: { notIn: NON_STAFF } },
    select: { id: true, firstName: true, lastName: true, email: true, role: true },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    take: 1000,
  });
  const out: { id: string; name: string; email: string; role: string }[] = [];
  for (const u of users) {
    if (u.role === UserRole.SUPER_ADMIN) continue;
    const { viewer } = await viewerFor(u.id, institutionId, u.role);
    if (canUseSource(viewer, source)) out.push({ id: u.id, name: `${u.firstName} ${u.lastName}`.trim(), email: u.email.toLowerCase(), role: u.role });
  }
  return out;
}

/**
 * Spec decision 8: a scheduled custom report goes only to staff of the
 * school holding the source's view right — never to a free-typed address.
 * 422 naming the addresses that are not allowed.
 */
export async function assertCustomRecipients(institutionId: string, source: SourceKey, recipients: string[]): Promise<void> {
  const allowed = new Set((await permittedRecipients(institutionId, source)).map((u) => u.email));
  const refused = recipients.filter((r) => !allowed.has(r.toLowerCase()));
  if (refused.length > 0) {
    throw new ValidationError(
      `These recipients are not staff of this school with access to ${SOURCES[source].label.toLowerCase()}: ${refused.join(', ')}`,
    );
  }
}

/** Of `recipients`, the ones still allowed at run time (lower-cased). */
export async function stillPermittedRecipients(institutionId: string, source: SourceKey, recipients: string[]): Promise<string[]> {
  const allowed = new Set((await permittedRecipients(institutionId, source)).map((u) => u.email));
  return recipients.map((r) => r.toLowerCase()).filter((r) => allowed.has(r));
}
