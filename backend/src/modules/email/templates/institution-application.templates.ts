import { PLATFORM_BRAND } from '../brand';
import { buildEmailLayout } from '../layout';
import { button, fallbackLink, paragraph, bnParagraph, infoTable } from '../components';
import type { EmailContent } from './auth.templates';

// =============================================================================
// Institution-application decision emails. Not tenant-overridable (same
// reasoning as auth.templates.ts): this is the one-time
// "set your password" link for a new school admin (P7: never a plaintext
// password), sent before the institution has any admin-editable
// template store of its own.
// =============================================================================

export function institutionApprovedEmail(opts: {
  institutionName: string;
  adminFirstName: string;
  adminEmail: string;
  /** One-time "set your password" link (P7): no password is ever emailed. */
  setPasswordUrl: string;
  expiresInHours: number;
  loginUrl: string;
}): EmailContent {
  const subject = `${opts.institutionName} is approved — set your admin password`;
  const bodyHtml =
    paragraph(`Hi ${opts.adminFirstName}, your institution "${opts.institutionName}" has been approved on ${PLATFORM_BRAND.name}.`) +
    infoTable([{ label: 'Login email', value: opts.adminEmail }]) +
    paragraph(`Choose your password with the button below. The link works once and expires in ${opts.expiresInHours} hours; after that, use "Forgot password" on the sign-in page.`) +
    button(opts.setPasswordUrl, 'Set my password') +
    fallbackLink(opts.setPasswordUrl) +
    paragraph(`Already set it? Sign in at ${opts.loginUrl}`) +
    bnParagraph(
      `আপনার প্রতিষ্ঠান "${opts.institutionName}" ${PLATFORM_BRAND.name}-এ অনুমোদিত হয়েছে। উপরের বোতামে ক্লিক করে নিজের পাসওয়ার্ড সেট করুন; লিঙ্কটি একবারই কাজ করবে এবং ${opts.expiresInHours} ঘণ্টা পর মেয়াদ শেষ হবে।`,
    );

  return {
    subject,
    html: buildEmailLayout({
      preheader: `Your ${opts.institutionName} account is ready — set your password.`,
      heading: 'Application approved',
      bodyHtml,
    }),
    text: [
      `Hi ${opts.adminFirstName},`,
      '',
      `Your institution "${opts.institutionName}" has been approved on ${PLATFORM_BRAND.name}.`,
      '',
      `Login email: ${opts.adminEmail}`,
      '',
      `Set your password (one-time link, expires in ${opts.expiresInHours} hours):`,
      opts.setPasswordUrl,
      '',
      `After that, sign in at ${opts.loginUrl}`,
      '',
      `[বাংলা] আপনার প্রতিষ্ঠান "${opts.institutionName}" অনুমোদিত হয়েছে। উপরের লিঙ্কে গিয়ে পাসওয়ার্ড সেট করুন।`,
    ].join('\n'),
  };
}

export function institutionRejectedEmail(opts: {
  applicantFirstName: string;
  institutionName: string;
  reason: string;
}): EmailContent {
  const subject = `Update on your ${opts.institutionName} application`;
  const bodyHtml =
    paragraph(`Hi ${opts.applicantFirstName}, we've reviewed your application for "${opts.institutionName}" and are unable to approve it at this time.`) +
    paragraph(`Reason: ${opts.reason}`) +
    paragraph('If you believe this is a mistake or would like to provide more information, please reply to this email.') +
    bnParagraph(`দুঃখিত, "${opts.institutionName}" এর জন্য আপনার আবেদনটি এই মুহূর্তে অনুমোদন করা যায়নি। কারণ: ${opts.reason}`);

  return {
    subject,
    html: buildEmailLayout({ preheader: 'An update on your institution application.', heading: 'Application not approved', bodyHtml }),
    text: [
      `Hi ${opts.applicantFirstName},`,
      '',
      `We've reviewed your application for "${opts.institutionName}" and are unable to approve it at this time.`,
      `Reason: ${opts.reason}`,
      '',
      'If you believe this is a mistake, please reply to this email.',
      '',
      `[বাংলা] দুঃখিত, আপনার আবেদনটি অনুমোদন করা যায়নি। কারণ: ${opts.reason}`,
    ].join('\n'),
  };
}
