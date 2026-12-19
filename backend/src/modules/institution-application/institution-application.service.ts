import crypto from 'crypto';
import { EmailPriority } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { NotFoundError, ConflictError, BadRequestError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import * as applicationRepository from './institution-application.repository';
import { provisionInstitutionAndAdmin } from '../institution/institution.service';
import type { PlanChoice } from '../platformBilling/planUpgrade.service';
import { checkEmailAuthorized } from '../authorized-email/authorized-email.service';
import type { SubmitApplicationDtoType } from './institution-application.dto';
import { sendEmail } from '../email/sender';
import { currentTransportMode } from '../email/transport';
import { issuePasswordSetupToken } from '../auth/auth.registration.service'; // P7
import { institutionApprovedEmail, institutionRejectedEmail } from '../email/templates/institution-application.templates';

export async function submitApplication(data: SubmitApplicationDtoType) {
  // Authorization gate: throws 401 for an email a Super Admin hasn't
  // pre-approved. Must run before any write so an unauthorized attempt
  // never leaves a PENDING application (or any other record) behind.
  await checkEmailAuthorized(data.applicantEmail);

  const existingInstitution = await prisma.institution.findUnique({ where: { slug: data.slug } });
  if (existingInstitution) {
    throw new ConflictError(`Institution Code / EIIN '${data.slug}' is already registered`);
  }

  // TOCTOU: two concurrent submissions for the same slug can both pass this
  // check and both land as PENDING; accepted for MVP since approveApplication
  // re-validates before provisioning and only one can win there. Not adding
  // DB-level locking/unique-partial-index for this.
  const existingPending = await applicationRepository.findPendingBySlug(data.slug);
  if (existingPending) {
    throw new ConflictError(`An application for Institution Code / EIIN '${data.slug}' is already pending review`);
  }

  // Intentionally not checking applicantEmail for an existing account here —
  // doing so would let an anonymous caller enumerate which emails already
  // have accounts. Collision is checked at approval time instead, behind
  // SUPER_ADMIN auth.
  const application = await applicationRepository.create(data);
  logger.info('New institution application submitted', { applicationId: application.id, slug: application.slug });
  return application;
}

export async function listApplications(status?: string) {
  return applicationRepository.list(status);
}

export async function getApplication(id: string) {
  const application = await applicationRepository.findById(id);
  if (!application) {
    throw new NotFoundError(`Application with ID '${id}' not found`);
  }
  return application;
}

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  const bytes = crypto.randomBytes(12);
  let pwd = '';
  for (let i = 0; i < 12; i++) {
    pwd += chars[bytes[i] % chars.length];
  }
  return pwd;
}

// P7: how long the admin has to follow the emailed set-password link.
const SETUP_LINK_TTL_HOURS = 72;

export async function approveApplication(id: string, actorUserId: string, planChoice?: PlanChoice) {
  const application = await applicationRepository.findById(id);
  if (!application) {
    throw new NotFoundError(`Application with ID '${id}' not found`);
  }
  if (application.status !== 'PENDING') {
    throw new BadRequestError(`Application has already been ${application.status.toLowerCase()}`);
  }

  // P7: nobody ever sees a password for this account. It is created with a
  // random throw-away one that is never emailed, returned or logged; the admin
  // chooses their own through the emailed one-time set-password link.
  const adminPassword = generatePassword();

  const result = await provisionInstitutionAndAdmin({
    name: application.institutionName,
    slug: application.slug,
    adminEmail: application.applicantEmail,
    adminPassword,
    adminFirstName: application.applicantFirstName,
    adminLastName: application.applicantLastName,
    address: application.address,
    phone: application.phone,
    planChoice,
  });

  await applicationRepository.markApproved(id, actorUserId, result.institution.id);

  await prisma.auditLog
    .create({
      data: {
        institutionId: result.institution.id,
        userId: actorUserId,
        action: 'APPROVE',
        resource: 'InstitutionApplication',
        resourceId: id,
        metadata: { slug: result.institution.slug, adminEmail: result.admin.email },
      },
    })
    .catch((err: Error) => {
      logger.error('Failed to write audit log for application approval', {
        error: err.message,
        applicationId: id,
      });
    });

  const link = await sendSetupLink({
    institutionId: result.institution.id,
    institutionName: result.institution.name,
    adminId: result.admin.id,
    adminEmail: result.admin.email,
    adminFirstName: application.applicantFirstName,
  });

  // B043: there is no password to show. The SUPER_ADMIN gets the one-time
  // set-password link itself (it is what the email carries) so it can be
  // handed over by phone/WhatsApp while email delivery is off.
  return { institution: result.institution, admin: result.admin, ...link };
}

/**
 * Mint a fresh one-time set-password link for a school admin and email it.
 * The raw link is also returned — only ever to a SUPER_ADMIN — because while
 * email is off it is the only way to get it to the new admin.
 */
async function sendSetupLink(p: {
  institutionId: string;
  institutionName: string;
  adminId: string;
  adminEmail: string;
  adminFirstName: string;
}): Promise<{ passwordSetupEmailed: boolean; emailFailed: boolean; setPasswordUrl: string | null; setupLinkExpiresInHours: number }> {
  let setupToken: string | null = null;
  try {
    setupToken = await issuePasswordSetupToken(p.adminId, p.adminEmail, SETUP_LINK_TTL_HOURS * 60);
  } catch (error) {
    logger.error('Failed to create set-password link for new school admin', {
      institutionId: p.institutionId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  const setPasswordUrl = setupToken
    ? `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(setupToken)}`
    : null;
  const approvalMail = institutionApprovedEmail({
    institutionName: p.institutionName,
    adminFirstName: p.adminFirstName,
    adminEmail: p.adminEmail,
    // No token (DB hiccup) -> sign-in page, where "Forgot password" mints a fresh link.
    setPasswordUrl: setPasswordUrl ?? `${env.FRONTEND_URL}/login`,
    expiresInHours: SETUP_LINK_TTL_HOURS,
    loginUrl: `${env.FRONTEND_URL}/login`,
  });
  const emailOn = currentTransportMode() !== 'demo';
  // B119: wait for the result so the super admin is told the truth. It was
  // fire-and-forget, and the dialog said "emailed" even when Brevo refused it.
  let emailed = false;
  try {
    const result = await sendEmail({
      to: p.adminEmail,
      subject: approvalMail.subject,
      html: approvalMail.html,
      text: approvalMail.text,
      template: 'institution-application.approved',
      priority: EmailPriority.P0_SECURITY,
      institutionId: p.institutionId,
    });
    emailed = result.ok;
    if (!result.ok && emailOn) {
      logger.error('Institution-approved set-password email not sent', {
        institutionId: p.institutionId,
        status: result.status,
        error: result.error,
      });
    }
  } catch (error) {
    logger.error('Failed to send institution-approved set-password email', {
      institutionId: p.institutionId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return {
    passwordSetupEmailed: emailed,
    emailFailed: emailOn && !emailed,
    setPasswordUrl,
    setupLinkExpiresInHours: SETUP_LINK_TTL_HOURS,
  };
}

/** B043: "Resend link" on an approved application (SUPER_ADMIN only). */
export async function resendSetupLink(id: string, actorUserId: string) {
  const application = await applicationRepository.findById(id);
  if (!application) throw new NotFoundError(`Application with ID '${id}' not found`);
  if (application.status !== 'APPROVED' || !application.createdInstitutionId) {
    throw new BadRequestError('Only an approved application has a set-password link to resend');
  }
  const institutionId = application.createdInstitutionId;
  const [institution, admin] = await Promise.all([
    prisma.institution.findUnique({ where: { id: institutionId }, select: { id: true, name: true, slug: true } }),
    prisma.user.findFirst({
      where: { institutionId, email: { equals: application.applicantEmail, mode: 'insensitive' } },
      select: { id: true, email: true, firstName: true, lastName: true },
    }),
  ]);
  if (!institution || !admin) throw new NotFoundError('The school admin account for this application was not found');
  const link = await sendSetupLink({
    institutionId,
    institutionName: institution.name,
    adminId: admin.id,
    adminEmail: admin.email,
    adminFirstName: admin.firstName,
  });
  logger.info('Set-password link re-sent', { applicationId: id, actorUserId });
  return { institution, admin, ...link };
}

export async function rejectApplication(id: string, reason: string, actorUserId: string) {
  const application = await applicationRepository.findById(id);
  if (!application) {
    throw new NotFoundError(`Application with ID '${id}' not found`);
  }
  if (application.status !== 'PENDING') {
    throw new BadRequestError(`Application has already been ${application.status.toLowerCase()}`);
  }

  const updated = await applicationRepository.markRejected(id, actorUserId, reason);

  // AuditLog.institutionId is a required FK — a rejected application never
  // creates an Institution, so there's no tenant row to attach a DB audit
  // entry to. Structured log only, unlike the approve path.
  logger.info('Institution application rejected', {
    applicationId: id,
    slug: application.slug,
    actorUserId,
    reason,
  });

  const rejectionMail = institutionRejectedEmail({
    applicantFirstName: application.applicantFirstName,
    institutionName: application.institutionName,
    reason,
  });
  sendEmail({
    to: application.applicantEmail,
    subject: rejectionMail.subject,
    html: rejectionMail.html,
    text: rejectionMail.text,
    template: 'institution-application.rejected',
    priority: EmailPriority.P1_TRANSACTIONAL,
  }).catch((error) => {
    logger.error('Failed to send institution-application-rejected email', {
      applicationId: id,
      error: error instanceof Error ? error.message : String(error),
    });
  });

  return updated;
}
