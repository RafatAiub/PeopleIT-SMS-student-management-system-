import { z } from 'zod';

// The notification "type" is the template key — one entry per business event.
// Keep in sync with DEFAULT_CHANNELS (notifications.service.ts) and
// DEFAULT_TEMPLATES (templates.defaults.ts) — both are exhaustive Records
// keyed on this list, so a missing entry is a compile error.
export const NOTIFICATION_TYPES = [
  // Student fees
  'INVOICE_ISSUED',
  'PAYMENT_RECEIVED',
  'FEE_REMINDER',
  'ABSENCE_ALERT',
  // Platform subscription billing (institute admin + super admin recipients)
  'SUBSCRIPTION_ACTIVATED',
  'SUBSCRIPTION_PAYMENT_FAILED',
  'SUBSCRIPTION_PAYMENT_REQUESTED',
  'SUBSCRIPTION_ADJUSTED',
  'SUBSCRIPTION_REFUND_INITIATED',
  'SUBSCRIPTION_REFUNDED',
  'SUBSCRIPTION_TRIAL_ENDING',
  'SUBSCRIPTION_TRIAL_EXPIRED',
  'SUBSCRIPTION_GRACE',
  'SUBSCRIPTION_SUSPENDED',
  // Platform lead capture (super admin recipients, no subject institution)
  'LEAD_SUBMITTED',
  // Staff/teacher leave workflow
  'LEAVE_REQUESTED',
  'LEAVE_APPROVED',
  'LEAVE_REJECTED',
  // School events published to an audience
  'EVENT_PUBLISHED',
  // event-rsvp: staff reminded audience members who have not answered
  'EVENT_RSVP_REMINDER',
  // Support tickets
  'SUPPORT_TICKET_CREATED',
  'SUPPORT_TICKET_REPLIED',
  'SUPPORT_TICKET_STATUS_CHANGED',
  // Academic results
  'RESULTS_PUBLISHED',
  // HR / payroll
  'PAYSLIP_ISSUED',
  // Tenant data export
  'DATA_EXPORT_READY',
  // T1 donations: monthly pledge reminder to a donor who has a portal account
  'DONATION_REMINDER',
  // T2 character: a badge was awarded to a student (guardians + the student)
  'BADGE_AWARDED',
  // T15 hifz: a student memorised (or passed the test of) a whole para
  'HIFZ_PARA_COMPLETED',
  // T4 admissions CRM: daily digest of a staff member's due/overdue tasks
  'CRM_TASK_DIGEST',
  // T9 parent-teacher appointments
  'APPOINTMENT_BOOKED',
  'APPOINTMENT_CONFIRMED',
  'APPOINTMENT_DECLINED',
  'APPOINTMENT_CANCELLED',
  'APPOINTMENT_REMINDER',
  // Track H: staff rejected a parent's bKash/Nagad TrxID fee submission
  'FEE_TRX_REJECTED',
  // B014/B107: a direct message arrived (in-app bell only)
  'MESSAGE_RECEIVED',
  // class-discussions: a teacher posted in the student's class feed
  'CLASS_POST',
] as const;

// Subset that concerns platform subscription billing — used by the frontend
// bell for icon severity and by tests. A billing notification's institutionId
// is the *subject* institution even when the recipient is a super admin whose
// own User.institutionId is null.
export const SUBSCRIPTION_NOTIFICATION_TYPES = [
  'SUBSCRIPTION_ACTIVATED',
  'SUBSCRIPTION_PAYMENT_FAILED',
  'SUBSCRIPTION_PAYMENT_REQUESTED',
  'SUBSCRIPTION_ADJUSTED',
  'SUBSCRIPTION_REFUND_INITIATED',
  'SUBSCRIPTION_REFUNDED',
  'SUBSCRIPTION_TRIAL_ENDING',
  'SUBSCRIPTION_TRIAL_EXPIRED',
  'SUBSCRIPTION_GRACE',
  'SUBSCRIPTION_SUSPENDED',
] as const;

export const NotificationTypeEnum = z.enum(NOTIFICATION_TYPES);
export type NotificationType = z.infer<typeof NotificationTypeEnum>;

export const NotificationQueryDto = z.object({
  unreadOnly: z.coerce.boolean().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const NotificationIdParamDto = z.object({
  id: z.string().min(1, 'Invalid notification ID'),
});

export type NotificationQueryDtoType = z.infer<typeof NotificationQueryDto>;

export const NotificationChannelEnum = z.enum(['IN_APP', 'EMAIL', 'SMS']);
// Preferences also cover PUSH (mute push per event). Templates do not: push
// reuses the IN_APP text, so a PUSH template could never be used.
export const PreferenceChannelEnum = z.enum(['IN_APP', 'EMAIL', 'SMS', 'PUSH']);

export const UpdatePreferencesDto = z.object({
  preferences: z
    .array(
      z.object({
        type: NotificationTypeEnum,
        channel: PreferenceChannelEnum,
        enabled: z.boolean(),
      }),
    )
    .min(1, 'At least one preference is required')
    .max(100),
});

export type UpdatePreferencesDtoType = z.infer<typeof UpdatePreferencesDto>;

export const TemplateParamsDto = z.object({
  key: NotificationTypeEnum,
  channel: NotificationChannelEnum,
});

export const UpsertTemplateDto = z.object({
  subject: z.string().max(300).optional().nullable(),
  body: z.string().min(1, 'Template body is required').max(5000),
  isActive: z.boolean().optional(),
});

export const SendTestDto = z.object({
  type: NotificationTypeEnum,
  channel: NotificationChannelEnum,
});

export type UpsertTemplateDtoType = z.infer<typeof UpsertTemplateDto>;
export type SendTestDtoType = z.infer<typeof SendTestDto>;
