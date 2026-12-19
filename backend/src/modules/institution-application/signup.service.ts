// =============================================================================
// 2026-12-20 self-serve sign-up: a school creates its own account from the
// website, on the Free plan, with no approval and no pre-authorised email.
// With `wantTrial` it starts the 30-day trial of the paid plan straight away.
// The frontend then signs in with the same email + password + school code.
// =============================================================================
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { ConflictError } from '../../utils/AppError';
import { provisionInstitutionAndAdmin } from '../institution/institution.service';
import { startTrial } from '../platformBilling/planUpgrade.service';
import type { SignupDtoType } from './institution-application.dto';

export async function selfSignup(dto: SignupDtoType): Promise<{ slug: string; email: string; trialEndsAt: string | null }> {
  // Checked here (as well as in provisioning) so both clashes get a clear message before anything is written.
  if (await prisma.institution.findUnique({ where: { slug: dto.slug }, select: { id: true } })) {
    throw new ConflictError(`Institution Code / EIIN '${dto.slug}' is already registered`);
  }
  if (await prisma.user.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' } }, select: { id: true } })) {
    throw new ConflictError('This email already has an account. Please sign in');
  }

  const result = await provisionInstitutionAndAdmin({
    name: dto.institutionName,
    slug: dto.slug,
    adminEmail: dto.email,
    adminPassword: dto.password,
    adminFirstName: dto.firstName,
    adminLastName: dto.lastName,
    phone: dto.phone,
    planChoice: 'FREE',
  });

  let trialEndsAt: string | null = null;
  if (dto.wantTrial) {
    const trial = await startTrial(result.institution.id, result.admin.id);
    trialEndsAt = trial.trialEndsAt ? trial.trialEndsAt.toISOString().slice(0, 10) : null;
  }

  await prisma.auditLog
    .create({
      data: {
        institutionId: result.institution.id,
        userId: result.admin.id,
        action: 'SELF_SIGNUP',
        resource: 'Institution',
        resourceId: result.institution.id,
        metadata: { slug: dto.slug, wantTrial: !!dto.wantTrial },
      },
    })
    .catch((err: Error) => logger.error('Audit write failed (self sign-up)', { error: err.message }));
  logger.info('Self-serve sign-up', { institutionId: result.institution.id, slug: dto.slug, wantTrial: !!dto.wantTrial });

  return { slug: result.institution.slug, email: result.admin.email, trialEndsAt };
}
