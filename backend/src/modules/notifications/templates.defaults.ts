import { NotificationType } from './notifications.dto';

// Bundled system templates, keyed `${type}:${channel}`. A tenant may override
// any of these with a NotificationTemplate row (see renderer.ts); these are the
// fallback so a freshly-onboarded institution has working notifications on day
// one without any seeding step.
//
// Placeholders are `{{var}}` only — no logic, no loops. Every value is
// substituted through interpolate(), which strips control characters.
//
// One template per (type, channel): an SMS is not a truncated email. SMS
// bodies are kept inside a single ~160-character segment so a long student
// name cannot silently double the send cost.
export interface DefaultTemplate {
  subject?: string;
  body: string;
}

export const DEFAULT_TEMPLATES: Record<string, DefaultTemplate> = {
  // ── INVOICE_ISSUED ──────────────────────────────────────────────────────
  'INVOICE_ISSUED:IN_APP': {
    subject: 'New invoice {{invoiceNo}}',
    body: 'Invoice {{invoiceNo}} for {{studentName}} is Tk {{amount}}, due {{dueDate}}.',
  },
  'INVOICE_ISSUED:EMAIL': {
    subject: 'Invoice {{invoiceNo}} from {{institutionName}}',
    body: [
      'Dear Student,',
      '',
      'A new invoice has been issued for {{studentName}}.',
      '',
      '  Invoice number : {{invoiceNo}}',
      '  Amount due     : Tk {{amount}}',
      '  Due date       : {{dueDate}}',
      '',
      'You can view the invoice and pay online from the Fees section of your portal.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'INVOICE_ISSUED:SMS': {
    body: 'Invoice {{invoiceNo}} for {{studentName}}: Tk {{amount}}, due {{dueDate}}. - {{institutionName}}',
  },

  // ── PAYMENT_RECEIVED ────────────────────────────────────────────────────
  'PAYMENT_RECEIVED:IN_APP': {
    subject: 'Payment received',
    body: 'Tk {{amount}} received against invoice {{invoiceNo}} for {{studentName}}. Thank you.',
  },
  'PAYMENT_RECEIVED:EMAIL': {
    subject: 'Payment received for invoice {{invoiceNo}}',
    body: [
      'Dear Student,',
      '',
      'We have received your payment. Thank you.',
      '',
      '  Invoice number : {{invoiceNo}}',
      '  Student        : {{studentName}}',
      '  Amount paid    : Tk {{amount}}',
      '  Balance due    : Tk {{dueAmount}}',
      '',
      'This message is your receipt confirmation.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'PAYMENT_RECEIVED:SMS': {
    body: 'Payment of Tk {{amount}} received for invoice {{invoiceNo}}. Balance Tk {{dueAmount}}. - {{institutionName}}',
  },

  // ── FEE_REMINDER ────────────────────────────────────────────────────────
  'FEE_REMINDER:IN_APP': {
    subject: 'Fee due: {{invoiceNo}}',
    body: 'Invoice {{invoiceNo}} (Tk {{amount}}) for {{studentName}} is due on {{dueDate}}.',
  },
  'FEE_REMINDER:EMAIL': {
    subject: 'Reminder: invoice {{invoiceNo}} is due {{dueDate}}',
    body: [
      'Dear Student,',
      '',
      'This is a reminder that the following invoice is due.',
      '',
      '  Invoice number : {{invoiceNo}}',
      '  Student        : {{studentName}}',
      '  Amount due     : Tk {{amount}}',
      '  Due date       : {{dueDate}}',
      '',
      'Please disregard this message if you have already paid.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'FEE_REMINDER:SMS': {
    body: 'Reminder: invoice {{invoiceNo}} (Tk {{amount}}) for {{studentName}} is due {{dueDate}}. - {{institutionName}}',
  },

  // ── ABSENCE_ALERT ───────────────────────────────────────────────────────
  'ABSENCE_ALERT:IN_APP': {
    subject: 'Absence recorded',
    body: '{{studentName}} was marked absent on {{date}}. Contact the school if this is unexpected.',
  },
  'ABSENCE_ALERT:EMAIL': {
    subject: '{{studentName}} was marked absent on {{date}}',
    body: [
      'Dear Student,',
      '',
      '{{studentName}} was recorded absent on {{date}}.',
      '',
      'If this is unexpected, please contact the school office.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'ABSENCE_ALERT:SMS': {
    body: '{{studentName}} was marked ABSENT on {{date}}. Please contact the school if unexpected. - {{institutionName}}',
  },

  // ── Platform subscription billing ───────────────────────────────────────
  // Recipients are institute admins and/or super admins. {{institutionName}}
  // is the subject institution (auto-injected). Kept factual and short.

  'SUBSCRIPTION_ACTIVATED:IN_APP': {
    subject: 'Subscription active',
    body: '{{institutionName}}: {{planName}} ({{billingCycle}}) is active until {{periodEnd}}. Payment of {{amount}} received.',
  },
  'SUBSCRIPTION_ACTIVATED:EMAIL': {
    subject: 'Subscription confirmed: {{planName}}',
    body: [
      'Hello,',
      '',
      'The subscription for {{institutionName}} is now active.',
      '',
      '  Plan        : {{planName}}',
      '  Billing     : {{billingCycle}}',
      '  Amount paid : {{amount}}',
      '  Active until: {{periodEnd}}',
      '',
      'You can review payments and receipts from the Subscription & Billing page.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_PAYMENT_FAILED:IN_APP': {
    subject: 'Subscription payment failed',
    body: 'The {{planName}} ({{billingCycle}}) payment of {{amount}} for {{institutionName}} did not go through. Please try again.',
  },
  'SUBSCRIPTION_PAYMENT_FAILED:EMAIL': {
    subject: 'Action needed: subscription payment did not complete',
    body: [
      'Hello,',
      '',
      'A subscription payment for {{institutionName}} did not complete.',
      '',
      '  Plan    : {{planName}}',
      '  Billing : {{billingCycle}}',
      '  Amount  : {{amount}}',
      '',
      'No charge was applied. You can retry from the Subscription & Billing page.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_PAYMENT_REQUESTED:IN_APP': {
    subject: 'Payment requested',
    body: 'The platform team requested a payment of {{amount}} for {{planName}} ({{billingCycle}}). Open Subscription & Billing to pay.',
  },
  'SUBSCRIPTION_PAYMENT_REQUESTED:EMAIL': {
    subject: 'Payment requested for your subscription',
    body: [
      'Hello,',
      '',
      'The PeopleIT team has requested a subscription payment for {{institutionName}}.',
      '',
      '  Plan    : {{planName}}',
      '  Billing : {{billingCycle}}',
      '  Amount  : {{amount}}',
      '',
      'Open the Subscription & Billing page and choose "Pay Now" to complete it.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_ADJUSTED:IN_APP': {
    subject: 'Subscription updated',
    body: 'The platform team updated {{institutionName}}\'s subscription ({{action}}). Active until {{periodEnd}}.',
  },
  'SUBSCRIPTION_ADJUSTED:EMAIL': {
    subject: 'Your subscription was updated by the PeopleIT team',
    body: [
      'Hello,',
      '',
      'The subscription for {{institutionName}} was updated by the PeopleIT team.',
      '',
      '  Change      : {{action}}',
      '  Reason      : {{reason}}',
      '  Active until : {{periodEnd}}',
      '',
      'No action is needed from you. Contact support if this looks wrong.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_REFUND_INITIATED:IN_APP': {
    subject: 'Refund started',
    body: 'A refund of {{amount}} for {{institutionName}} has been initiated with the payment gateway.',
  },
  'SUBSCRIPTION_REFUND_INITIATED:EMAIL': {
    subject: 'Refund initiated: {{amount}}',
    body: [
      'Hello,',
      '',
      'A refund has been initiated for {{institutionName}}.',
      '',
      '  Amount : {{amount}}',
      '  Reason : {{reason}}',
      '',
      'The gateway typically settles refunds within a few business days. You will',
      'get another message once it is confirmed.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_REFUNDED:IN_APP': {
    subject: 'Refund completed',
    body: 'The refund of {{amount}} for {{institutionName}} has been confirmed by the payment gateway.',
  },
  'SUBSCRIPTION_REFUNDED:EMAIL': {
    subject: 'Refund confirmed: {{amount}}',
    body: [
      'Hello,',
      '',
      'The refund for {{institutionName}} has been confirmed by the payment gateway.',
      '',
      '  Amount : {{amount}}',
      '',
      'It may take a few more days to appear on the original payment method.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_TRIAL_ENDING:IN_APP': {
    subject: 'Trial ending soon',
    body: 'Your free trial ends in {{daysRemaining}} day(s), on {{periodEnd}}. Choose a plan to keep access.',
  },
  'SUBSCRIPTION_TRIAL_ENDING:EMAIL': {
    subject: 'Your PeopleIT trial ends in {{daysRemaining}} day(s)',
    body: [
      'Hello,',
      '',
      'The free trial for {{institutionName}} ends on {{periodEnd}} ({{daysRemaining}} day(s) from now).',
      '',
      'To avoid any interruption, open the Subscription & Billing page and choose a',
      'plan before then.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_TRIAL_EXPIRED:IN_APP': {
    subject: 'Free trial ended',
    body: 'The free trial for {{institutionName}} ended on {{endedOn}}. Choose a plan on the Subscription & Billing page to keep full access.',
  },
  'SUBSCRIPTION_TRIAL_EXPIRED:EMAIL': {
    subject: 'Your PeopleIT free trial has ended',
    body: [
      'Hello,',
      '',
      'The free trial for {{institutionName}} ended on {{endedOn}}.',
      '',
      'Open the Subscription & Billing page and choose a plan to continue using',
      'PeopleIT without interruption. Your data is safe in the meantime.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_GRACE:IN_APP': {
    subject: 'Subscription expired: grace period',
    body: '{{institutionName}}\'s subscription has lapsed. You have {{daysRemaining}} day(s) (until {{graceEndsAt}}) before access is suspended.',
  },
  'SUBSCRIPTION_GRACE:EMAIL': {
    subject: 'Renew now: {{daysRemaining}} day(s) before suspension',
    body: [
      'Hello,',
      '',
      'The subscription for {{institutionName}} has expired and is in its grace period.',
      '',
      '  Access is suspended on : {{graceEndsAt}}',
      '  Days remaining         : {{daysRemaining}}',
      '',
      'Renew from the Subscription & Billing page to keep your account active.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  'SUBSCRIPTION_SUSPENDED:IN_APP': {
    subject: 'Account suspended',
    body: '{{institutionName}}\'s account has been suspended because the subscription grace period ended. Renew to restore access.',
  },
  'SUBSCRIPTION_SUSPENDED:EMAIL': {
    subject: 'Account suspended: subscription not renewed',
    body: [
      'Hello,',
      '',
      'Access for {{institutionName}} has been suspended because the subscription',
      'grace period ended without a renewal.',
      '',
      'Staff and students cannot sign in until the subscription is renewed. Open the',
      'Subscription & Billing page (still reachable by the institute admin) to pay,',
      'or contact the PeopleIT team.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },

  // ── Platform lead capture ───────────────────────────────────────────────
  // Recipient is every SUPER_ADMIN. institutionId is the internal platform
  // anchor row (see config/platformInstitution.ts), never a real tenant, so
  // {{institutionName}} here is deliberately overridden by the caller to the
  // prospect's own institution name rather than left as the anchor's name.
  'LEAD_SUBMITTED:IN_APP': {
    subject: 'New demo request: {{leadName}}',
    body: '{{leadName}} ({{leadPhone}}) requested a demo for {{institutionName}}. Source: {{source}}.',
  },
  'LEAD_SUBMITTED:EMAIL': {
    subject: 'New lead: {{leadName}}, {{institutionName}}',
    body: [
      'Hello,',
      '',
      'A new demo request came in from the public request-demo form.',
      '',
      '  Name        : {{leadName}}',
      '  Phone       : {{leadPhone}}',
      '  Email       : {{leadEmail}}',
      '  Institution : {{institutionName}}',
      '  Source      : {{source}}',
      '',
      'Qualify and authorize this contact from Super Admin > Leads.',
      '',
      'PeopleNIT SMS',
    ].join('\n'),
  },
  'LEAD_SUBMITTED:SMS': {
    body: 'New lead: {{leadName}} ({{leadPhone}}) - {{institutionName}}. Check Super Admin > Leads.',
  },

  // ── Staff/teacher leave workflow ────────────────────────────────────────
  'LEAVE_REQUESTED:IN_APP': {
    subject: 'New leave request: {{applicantName}}',
    body: '{{applicantName}} requested {{leaveTypeName}} leave from {{startDate}} to {{endDate}} ({{totalDays}} day(s)).',
  },
  'LEAVE_REQUESTED:EMAIL': {
    subject: 'Leave request from {{applicantName}}',
    body: [
      'Hello,',
      '',
      '{{applicantName}} has submitted a leave request.',
      '',
      '  Leave type : {{leaveTypeName}}',
      '  From       : {{startDate}}',
      '  To         : {{endDate}}',
      '  Total days : {{totalDays}}',
      '  Reason     : {{reason}}',
      '',
      'Review and approve or reject it from the Leave Management page.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },

  'LEAVE_APPROVED:IN_APP': {
    subject: 'Leave request approved',
    body: 'Your {{leaveTypeName}} leave from {{startDate}} to {{endDate}} ({{totalDays}} day(s)) was approved.',
  },
  'LEAVE_APPROVED:EMAIL': {
    subject: 'Your leave request was approved',
    body: [
      'Dear {{applicantName}},',
      '',
      'Your leave request has been approved.',
      '',
      '  Leave type : {{leaveTypeName}}',
      '  From       : {{startDate}}',
      '  To         : {{endDate}}',
      '  Total days : {{totalDays}}',
      '  Comment    : {{reviewerComment}}',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },

  'LEAVE_REJECTED:IN_APP': {
    subject: 'Leave request rejected',
    body: 'Your {{leaveTypeName}} leave from {{startDate}} to {{endDate}} ({{totalDays}} day(s)) was rejected. Reason: {{reviewerComment}}',
  },
  'LEAVE_REJECTED:EMAIL': {
    subject: 'Your leave request was rejected',
    body: [
      'Dear {{applicantName}},',
      '',
      'Your leave request has been rejected.',
      '',
      '  Leave type : {{leaveTypeName}}',
      '  From       : {{startDate}}',
      '  To         : {{endDate}}',
      '  Total days : {{totalDays}}',
      '  Reason     : {{reviewerComment}}',
      '',
      'Contact the office if you have questions.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  // ── EVENT_PUBLISHED ─────────────────────────────────────────────────────
  'EVENT_PUBLISHED:IN_APP': {
    subject: 'New event: {{eventTitle}}',
    body: '{{eventTitle}}: {{eventWhen}} at {{venue}}.',
  },
  // ── EVENT_RSVP_REMINDER (event-rsvp) ────────────────────────────────────
  'EVENT_RSVP_REMINDER:IN_APP': {
    subject: 'Will you come? {{eventTitle}}',
    body: 'Please answer Going, Maybe or Not going for {{eventTitle}} ({{eventWhen}}) before {{deadline}}.',
  },

  // ── SUPPORT_TICKET_CREATED ──────────────────────────────────────────────
  'SUPPORT_TICKET_CREATED:IN_APP': {
    subject: 'Support ticket opened',
    body: 'Your ticket "{{ticketSubject}}" has been received.',
  },
  'SUPPORT_TICKET_CREATED:EMAIL': {
    subject: 'We received your support ticket',
    body: [
      'Hello,',
      '',
      'Your support ticket has been received.',
      '',
      '  Subject : {{ticketSubject}}',
      '  Status  : {{status}}',
      '',
      'We will get back to you soon.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },

  // ── SUPPORT_TICKET_REPLIED ───────────────────────────────────────────────
  'SUPPORT_TICKET_REPLIED:IN_APP': {
    subject: 'New reply on your ticket',
    body: 'There is a new reply on "{{ticketSubject}}".',
  },
  'SUPPORT_TICKET_REPLIED:EMAIL': {
    subject: 'New reply: {{ticketSubject}}',
    body: [
      'Hello,',
      '',
      'There is a new reply on your support ticket.',
      '',
      '  Subject : {{ticketSubject}}',
      '  Status  : {{status}}',
      '',
      'Sign in to view and reply.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },

  // ── SUPPORT_TICKET_STATUS_CHANGED ────────────────────────────────────────
  'SUPPORT_TICKET_STATUS_CHANGED:IN_APP': {
    subject: 'Ticket status updated',
    body: '"{{ticketSubject}}" is now {{status}}.',
  },
  'SUPPORT_TICKET_STATUS_CHANGED:EMAIL': {
    subject: 'Ticket status updated: {{ticketSubject}}',
    body: [
      'Hello,',
      '',
      'Your support ticket status has changed.',
      '',
      '  Subject     : {{ticketSubject}}',
      '  New status  : {{status}}',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },

  // ── RESULTS_PUBLISHED ────────────────────────────────────────────────────
  'RESULTS_PUBLISHED:IN_APP': {
    subject: 'Results published: {{examName}}',
    body: 'Results for {{studentName}} in {{examName}} are now available.',
  },
  'RESULTS_PUBLISHED:EMAIL': {
    subject: '{{examName}} results are published',
    body: [
      'Dear Student/Guardian,',
      '',
      'Results have been published for {{studentName}}.',
      '',
      '  Exam : {{examName}}',
      '',
      'Sign in to your portal to view the full result.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  // Parent loop: only sent when staff tick "Also send SMS" after publishing.
  'RESULTS_PUBLISHED:SMS': {
    body: '{{examName}} results for {{studentName}} are out. Log in to see them. - {{institutionName}}',
  },

  // ── PAYSLIP_ISSUED ───────────────────────────────────────────────────────
  // Subject is deliberately figure-free (rule: no salary amounts in the
  // subject line, which can surface in previews/push notifications) — the
  // net amount only appears inside the body of this 1:1 message.
  'PAYSLIP_ISSUED:IN_APP': {
    subject: 'Your payslip is ready',
    body: 'Your payslip for {{payPeriod}} ({{payslipNo}}) is ready.',
  },
  'PAYSLIP_ISSUED:EMAIL': {
    subject: 'Your payslip for {{payPeriod}} is ready',
    body: [
      'Dear Staff Member,',
      '',
      'Your payslip has been issued.',
      '',
      '  Pay period  : {{payPeriod}}',
      '  Payslip no. : {{payslipNo}}',
      '  Net amount  : Tk {{netAmount}}',
      '',
      'Sign in to your portal to view or download the full payslip.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },

  // ── DATA_EXPORT_READY ────────────────────────────────────────────────────
  'DATA_EXPORT_READY:IN_APP': {
    subject: 'Your data export is ready',
    body: 'Your requested data export is ready to download (expires {{expiresAt}}).',
  },
  'DATA_EXPORT_READY:EMAIL': {
    subject: 'Your data export is ready to download',
    body: [
      'Hello,',
      '',
      'The data export you requested is ready.',
      '',
      '  Download : {{downloadUrl}}',
      '  Expires  : {{expiresAt}}',
      '',
      'After it expires you will need to request a new export.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },

  // ── DONATION_REMINDER (T1) ──────────────────────────────────────────────
  'DONATION_REMINDER:IN_APP': {
    subject: 'Monthly donation reminder',
    body: 'Your monthly pledge of Tk {{amount}} to {{fundName}} is due on {{dueDate}}. JazakAllahu khairan.',
  },
  'DONATION_REMINDER:EMAIL': {
    subject: 'Monthly donation reminder from {{institutionName}}',
    body: [
      'Dear {{donorName}},',
      '',
      'This is a reminder of your monthly pledge.',
      '',
      '  Fund   : {{fundName}}',
      '  Amount : Tk {{amount}}',
      '  Due    : {{dueDate}}',
      '',
      'If you have already given this month, please ignore this message. May Allah reward you.',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'DONATION_REMINDER:SMS': {
    body: 'Reminder: your monthly donation of Tk {{amount}} ({{fundName}}) is due {{dueDate}}. JazakAllah khair. - {{institutionName}}',
  },
  // ── MESSAGE_RECEIVED (B014/B107) — bilingual (English, then Bangla) ─────
  'MESSAGE_RECEIVED:IN_APP': {
    subject: 'New message from {{senderName}} / {{senderName}}-এর নতুন বার্তা',
    body: '{{preview}}',
  },
  // ── CLASS_POST (class-discussions) — bilingual (English, then Bangla) ──
  'CLASS_POST:IN_APP': {
    subject: 'New post in {{className}} / {{className}}-এ নতুন পোস্ট',
    body: '{{authorName}}: {{excerpt}}',
  },
  // ── HIFZ_PARA_COMPLETED (T15) — bilingual (English, then Bangla) ───────
  'HIFZ_PARA_COMPLETED:IN_APP': {
    subject: 'Para {{para}} completed / পারা {{para}} সম্পন্ন',
    body: '{{studentName}} has completed para {{para}} ({{status}}). Alhamdulillah! {{studentName}} পারা {{para}} সম্পন্ন করেছে ({{statusBn}})। আলহামদুলিল্লাহ!',
  },
  // ── BADGE_AWARDED (T2) — bilingual (English, then Bangla) ───────────────
  'BADGE_AWARDED:IN_APP': {
    subject: 'Badge awarded: {{badgeName}} / ব্যাজ: {{badgeNameBn}}',
    body: '{{studentName}} earned the "{{badgeName}}" badge (+{{points}} points). {{studentName}} "{{badgeNameBn}}" ব্যাজ পেয়েছে (+{{points}} পয়েন্ট)।',
  },
  'BADGE_AWARDED:EMAIL': {
    subject: '{{studentName}} earned a badge / ব্যাজ অর্জন ({{institutionName}})',
    body: [
      'Assalamu alaikum,',
      '',
      '{{studentName}} has been awarded the "{{badgeName}}" badge.',
      '',
      '  Points : +{{points}}',
      '  Reason : {{reason}}',
      '',
      'আসসালামু আলাইকুম,',
      '',
      '{{studentName}} "{{badgeNameBn}}" ব্যাজ অর্জন করেছে।',
      '',
      '  পয়েন্ট : +{{points}}',
      '  কারণ   : {{reason}}',
      '',
      'Sign in to the portal to see all badges. / সব ব্যাজ দেখতে পোর্টালে লগইন করুন।',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  // ── CRM_TASK_DIGEST (T4) — bilingual (English, then Bangla) ─────────────
  'CRM_TASK_DIGEST:IN_APP': {
    subject: 'Admissions: {{total}} follow-ups due / ভর্তি: {{total}}টি ফলো-আপ বাকি',
    body: 'Overdue {{overdue}}, due today {{dueToday}}, enquiry next steps {{followUps}}. মেয়াদোত্তীর্ণ {{overdue}}, আজ {{dueToday}}, এনকোয়ারির পরবর্তী ধাপ {{followUps}}।',
  },
  'CRM_TASK_DIGEST:EMAIL': {
    subject: 'Your admissions follow-ups for {{date}} / আজকের ভর্তি ফলো-আপ ({{institutionName}})',
    body: [
      'Hello,',
      '',
      'Here is what needs your attention today:',
      '',
      '  Overdue tasks      : {{overdue}}',
      '  Tasks due today    : {{dueToday}}',
      '  Enquiry next steps : {{followUps}}',
      '',
      '{{list}}',
      '',
      'আজ আপনার যা করণীয়: মেয়াদোত্তীর্ণ কাজ {{overdue}}টি, আজকের কাজ {{dueToday}}টি, এনকোয়ারির পরবর্তী ধাপ {{followUps}}টি।',
      '',
      'Open Admissions → My tasks in the portal. / পোর্টালে ভর্তি → আমার কাজ খুলুন।',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  // ── T9 appointments — bilingual IN_APP/EMAIL (English, then Bangla). SMS is
  // English-only so it stays one 160-character segment (a Bangla SMS is
  // 70 characters per segment); a school can override it in Bangla.
  'APPOINTMENT_BOOKED:IN_APP': {
    subject: 'New appointment: {{studentName}} / নতুন সাক্ষাৎ: {{studentName}}',
    body: "{{studentName}}'s family booked {{date}} at {{time}} ({{status}}). Reason: {{reason}}. {{studentName}}-এর অভিভাবক {{dateBn}}, {{time}}-এ সাক্ষাৎ বুক করেছেন।",
  },
  'APPOINTMENT_BOOKED:EMAIL': {
    subject: 'New parent–teacher appointment: {{studentName}}, {{date}} {{time}} / নতুন সাক্ষাৎ',
    body: [
      'Hello {{teacherName}},',
      '',
      "{{studentName}}'s family has booked an appointment with you.",
      '',
      '  Date   : {{date}}',
      '  Time   : {{time}}',
      '  Where  : {{place}}',
      '  Reason : {{reason}}',
      '  Status : {{status}}',
      '',
      '{{studentName}}-এর অভিভাবক আপনার সাথে {{dateBn}}, {{time}}-এ সাক্ষাৎ বুক করেছেন।',
      '',
      'Open Appointments in the portal to see your day. / পোর্টালে "সাক্ষাৎ" খুলুন।',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'APPOINTMENT_CONFIRMED:IN_APP': {
    subject: 'Appointment confirmed / সাক্ষাৎ নিশ্চিত',
    body: '{{teacherName}}, {{date}} at {{time}} ({{place}}) about {{studentName}}. {{teacherName}}-এর সাথে {{dateBn}}, {{time}}-এ সাক্ষাৎ নিশ্চিত হয়েছে।',
  },
  'APPOINTMENT_CONFIRMED:EMAIL': {
    subject: 'Appointment confirmed with {{teacherName}} on {{date}} {{time}} / সাক্ষাৎ নিশ্চিত',
    body: [
      'Dear Guardian,',
      '',
      'Your parent–teacher appointment is confirmed.',
      '',
      '  Student : {{studentName}}',
      '  Teacher : {{teacherName}}',
      '  Date    : {{date}}',
      '  Time    : {{time}}',
      '  Where   : {{place}}',
      '',
      'প্রিয় অভিভাবক,',
      '',
      '{{studentName}}-এর বিষয়ে {{teacherName}}-এর সাথে {{dateBn}}, {{time}}-এ আপনার সাক্ষাৎ নিশ্চিত হয়েছে। স্থান: {{place}}',
      '',
      'You can add it to your calendar or cancel from Appointments in the portal. / পোর্টালের "সাক্ষাৎ" পাতা থেকে ক্যালেন্ডারে যোগ বা বাতিল করতে পারবেন।',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'APPOINTMENT_CONFIRMED:SMS': {
    body: 'Appointment confirmed: {{teacherName}}, {{date}} {{time}}, {{place}}. - {{institutionName}}',
  },
  'APPOINTMENT_DECLINED:IN_APP': {
    subject: 'Appointment not accepted / সাক্ষাৎ গৃহীত হয়নি',
    body: '{{teacherName}} could not accept {{date}} at {{time}}. Please pick another time. {{teacherName}} {{dateBn}}, {{time}}-এর অনুরোধটি গ্রহণ করতে পারেননি। অন্য সময় বেছে নিন।',
  },
  'APPOINTMENT_DECLINED:EMAIL': {
    subject: 'Appointment request for {{date}} {{time}} not accepted / সাক্ষাতের অনুরোধ গৃহীত হয়নি',
    body: [
      'Dear Guardian,',
      '',
      '{{teacherName}} could not accept your request for {{date}} at {{time}}.',
      '  Note : {{cancelReason}}',
      '',
      'Please book another time from Appointments in the portal.',
      '',
      '{{teacherName}} {{dateBn}}, {{time}}-এর অনুরোধটি গ্রহণ করতে পারেননি। পোর্টাল থেকে অন্য সময় বুক করুন।',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'APPOINTMENT_DECLINED:SMS': {
    body: '{{teacherName}} could not accept {{date}} {{time}}. Please book another time in the portal. - {{institutionName}}',
  },
  'APPOINTMENT_CANCELLED:IN_APP': {
    subject: 'Appointment cancelled / সাক্ষাৎ বাতিল',
    body: '{{studentName}} with {{teacherName}}, {{date}} at {{time}} was cancelled. {{dateBn}}, {{time}}-এর সাক্ষাৎ বাতিল হয়েছে।',
  },
  'APPOINTMENT_CANCELLED:EMAIL': {
    subject: 'Appointment cancelled: {{date}} {{time}} / সাক্ষাৎ বাতিল',
    body: [
      'Hello,',
      '',
      'The appointment below has been cancelled.',
      '',
      '  Student : {{studentName}}',
      '  Teacher : {{teacherName}}',
      '  Date    : {{date}}',
      '  Time    : {{time}}',
      '  Reason  : {{cancelReason}}',
      '',
      '{{studentName}}-এর বিষয়ে {{teacherName}}-এর সাথে {{dateBn}}, {{time}}-এর সাক্ষাৎ বাতিল হয়েছে।',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'APPOINTMENT_CANCELLED:SMS': {
    body: 'Appointment with {{teacherName}} on {{date}} {{time}} is cancelled. - {{institutionName}}',
  },
  'APPOINTMENT_REMINDER:IN_APP': {
    subject: 'Appointment {{when}} / সাক্ষাৎ {{whenBn}}',
    body: '{{studentName}} with {{teacherName}}: {{date}} at {{time}}, {{place}}. {{teacherName}}-এর সাথে সাক্ষাৎ {{whenBn}}, {{time}}-এ।',
  },
  'APPOINTMENT_REMINDER:EMAIL': {
    subject: 'Reminder: appointment {{when}} with {{teacherName}} / সাক্ষাতের রিমাইন্ডার',
    body: [
      'Dear Guardian,',
      '',
      'A reminder of your parent–teacher appointment {{when}}.',
      '',
      '  Student : {{studentName}}',
      '  Teacher : {{teacherName}}',
      '  Date    : {{date}}',
      '  Time    : {{time}}',
      '  Where   : {{place}}',
      '',
      'রিমাইন্ডার: {{studentName}}-এর বিষয়ে {{teacherName}}-এর সাথে আপনার সাক্ষাৎ {{whenBn}}, {{dateBn}}, {{time}}-এ। স্থান: {{place}}',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'APPOINTMENT_REMINDER:SMS': {
    body: 'Reminder: meeting with {{teacherName}} {{when}}, {{date}} {{time}}, {{place}}. - {{institutionName}}',
  },

  // ── FEE_TRX_REJECTED (Track H) ──────────────────────────────────────────
  // English and Bangla together, like the appointment notices: the school's
  // language setting is not known at render time.
  'FEE_TRX_REJECTED:IN_APP': {
    subject: '{{providerName}} payment not accepted / পেমেন্ট গ্রহণ করা হয়নি',
    body: 'Your {{providerName}} payment of Tk {{amount}} (TrxID {{trxId}}) for invoice {{invoiceNo}} ({{studentName}}) was not accepted. Reason: {{reason}}. Please check and submit again. আপনার {{providerName}} পেমেন্ট (TrxID {{trxId}}) গ্রহণ করা হয়নি। কারণ: {{reason}}',
  },
  'FEE_TRX_REJECTED:EMAIL': {
    subject: 'Your {{providerName}} payment for invoice {{invoiceNo}} was not accepted',
    body: [
      'Dear Guardian,',
      '',
      'We could not accept the {{providerName}} payment you submitted.',
      '',
      '  Invoice number : {{invoiceNo}}',
      '  Student        : {{studentName}}',
      '  Amount         : Tk {{amount}}',
      '  TrxID          : {{trxId}}',
      '  Reason         : {{reason}}',
      '',
      'Please check the TrxID and amount and submit again from the Fees page, or contact the school office.',
      '',
      'আপনার পাঠানো {{providerName}} পেমেন্ট (TrxID {{trxId}}) গ্রহণ করা যায়নি। কারণ: {{reason}}। ফি পেজ থেকে আবার জমা দিন বা স্কুল অফিসে যোগাযোগ করুন।',
      '',
      '{{institutionName}}',
    ].join('\n'),
  },
  'FEE_TRX_REJECTED:SMS': {
    body: '{{providerName}} TrxID {{trxId}} for {{invoiceNo}} not accepted: {{reason}}. Please resubmit. - {{institutionName}}',
  },
};

export function defaultTemplateKey(type: NotificationType, channel: string): string {
  return `${type}:${channel}`;
}
