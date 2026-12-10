import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/AppError';

// =============================================================================
// B078: a school admin can help a staff member, student or guardian who lost
// their phone (two-step verification) or forgot their password. Admin and
// platform accounts are excluded: those resets go through PeopleNIT support.
// Every call is recorded by the auditLog middleware on the route.
// =============================================================================

const PROTECTED_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

async function findResettableUser(institutionId: string, targetId: string, actorId: string) {
  if (targetId === actorId) throw new BadRequestError('Use your own Security settings to change your own sign-in.');
  const user = await prisma.user.findFirst({
    where: { id: targetId, institutionId },
    select: { id: true, role: true, twoFactorEnabled: true },
  });
  if (!user) throw new NotFoundError('User not found');
  if (PROTECTED_ROLES.has(user.role)) {
    throw new ForbiddenError("An admin's sign-in can only be reset by PeopleNIT support.");
  }
  return user;
}

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i++) out += chars[bytes[i] % chars.length];
  return out;
}

/** Turns two-step verification off and signs the user out everywhere. */
export async function resetTwoFactor(institutionId: string, targetId: string, actorId: string) {
  const user = await findResettableUser(institutionId, targetId, actorId);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: false, twoFactorMethod: null, twoFactorSecret: null, twoFactorVerifiedAt: null },
    }),
    prisma.backupCode.deleteMany({ where: { userId: user.id } }),
    prisma.otpCode.updateMany({ where: { userId: user.id, consumedAt: null }, data: { consumedAt: new Date() } }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, isRevoked: false }, data: { isRevoked: true } }),
  ]);
  logger.warn('Two-step verification reset by admin', { institutionId, userId: user.id, actorId });
  return { wasEnabled: user.twoFactorEnabled };
}

/** Sets a new password (given, or generated and returned once) and signs the user out everywhere. */
export async function resetPassword(institutionId: string, targetId: string, actorId: string, password?: string) {
  const user = await findResettableUser(institutionId, targetId, actorId);
  const plain = password ?? generatePassword();
  const passwordHash = await bcrypt.hash(plain, env.BCRYPT_ROUNDS ?? 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, isRevoked: false }, data: { isRevoked: true } }),
  ]);
  // Never log the password itself.
  logger.info('Password reset by admin', { institutionId, userId: user.id, actorId });
  return { password: plain };
}
