import crypto from 'crypto';
import { EmailPriority } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { NotFoundError, ConflictError, BadRequestError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import * as applicationRepository from './institution-application.repository';
import { provisionInstitutionAndAdmin } from '../institution/institution.service';
import { checkEmailAuthorized } from '../authorized-email/authorized-email.service';
import type { SubmitApplicationDtoType } from './institution-application.dto';
import { sendEmail } from '../email/sender';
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

export async function approveApplication(id: string, actorUserId: string) {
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

  // Fire-and-forget, P0 (security/credentials): the set-password link. A
  // failure here must not fail the approval itself (the institution is already
  // provisioned); the approver can re-send it with the admin's own "Forgot
  // password" flow.
  let setupToken: string | null = null;
  try {
    setupToken = await issuePasswordSetupToken(result.admin.id, result.admin.email, SETUP_LINK_TTL_HOURS * 60);
  } catch (error) {
    logger.error('Failed to create set-password link for new school admin', {
      institutionId: result.institution.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  const approvalMail = institutionApprovedEmail({
    institutionName: result.institution.name,
    adminFirstName: application.applicantFirstName,
    adminEmail: result.admin.email,
    // No token (DB hiccup) -> sign-in page, where "Forgot password" mints a fresh link.
    setPasswordUrl: setupToken
      ? `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(setupToken)}`
      : `${env.FRONTEND_URL}/login`,
    expiresInHours: SETUP_LINK_TTL_HOURS,
    loginUrl: `${env.FRONTEND_URL}/login`,
  });
  sendEmail({
    to: result.admin.email,
    subject: approvalMail.subject,
    html: approvalMail.html,
    text: approvalMail.text,
    template: 'institution-application.approved',
    priority: EmailPriority.P0_SECURITY,
    institutionId: result.institution.id,
  }).catch((error) => {
    logger.error('Failed to send institution-approved set-password email', {
      institutionId: result.institution.id,
      error: error instanceof Error ? error.message : String(error),
    });
  });

  return { institution: result.institution, admin: result.admin, passwordSetupEmailed: true };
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
