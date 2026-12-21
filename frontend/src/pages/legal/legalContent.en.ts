import type { LegalDocs } from './legalConfig';

/**
 * English legal text. Placeholders in [square brackets] must be filled by the
 * owner before launch: [Company legal name], [Address], [Support phone],
 * [Support email], [X days].
 */
export const legalEn: LegalDocs = {
  terms: {
    title: 'Terms of Service',
    intro:
      'These terms govern your use of PeopleNIT SMS, a school and madrasa management service. By applying for or using an account you agree to them.',
    sections: [
      {
        h: '1. Who we are',
        p: [
          'PeopleNIT SMS is operated by [Company legal name] ("PeopleNIT", "we", "us"), of [Address]. You can reach us on [Support phone] or [Support email].',
        ],
      },
      {
        h: '2. The service',
        p: [
          'PeopleNIT provides a web service that helps schools, madrasas and coaching centres ("the school") manage students, guardians, staff, attendance, exams and results, fees, notices, SMS and related records.',
        ],
      },
      {
        h: '3. School accounts and responsibility for data',
        ul: [
          'An account belongs to the school. The person who applies must be authorised to act for the school.',
          'The school is the data controller for the information it enters about students, guardians and staff. PeopleNIT is the data processor and handles that information only to provide the service and on the school\'s instructions.',
          'The school is responsible for the accuracy and lawfulness of the data it enters, for having the right to enter it, and for the actions of the users it creates.',
          'Keep passwords secret. Tell us at once if you think an account has been misused.',
        ],
      },
      {
        h: '4. Acceptable use',
        ul: [
          'Do not use the service for anything unlawful, or to harass, defraud or mislead anyone.',
          'Do not send spam or messages unrelated to the school through the SMS or email features.',
          'Do not try to break, overload or reverse-engineer the service, or to access another school\'s data.',
          'We may suspend an account that breaks these rules.',
        ],
      },
      {
        h: '5. Billing',
        ul: [
          'The school pays PeopleNIT a monthly fee, either a flat amount or an amount per student, as agreed when the account is set up.',
          'A monthly invoice is issued and is due by the 10th of the month. We send reminders before and after the due date.',
          'Payment is made by bKash or Nagad to the number shown in the app. The school submits the transaction ID, and PeopleNIT staff check and approve it.',
          'If an invoice is unpaid, access may be reduced to Restricted (some features are limited) and then Disabled. Access is re-enabled after the payment is approved. Your data is not deleted because of non-payment during this time.',
          'Fees may change with notice given in the app or by email before the next billing month.',
        ],
      },
      {
        h: '6. SMS credits',
        p: [
          'SMS credits are prepaid. They are used as messages are sent and can be bought in advance through the app. See the Refund Policy for what happens to unused credits.',
        ],
      },
      {
        h: '7. Termination and data export',
        ul: [
          'The school may stop using the service at any time. We may end or suspend an account for breach of these terms or serious non-payment, with notice where practical.',
          'The school can export its data from the app (Data Export) at any time, and may ask us for an export when closing an account.',
          'Records deleted by the school stay in the trash for 30 days and are then permanently deleted. After an account is closed we delete its data within a reasonable period, unless the law requires us to keep it.',
        ],
      },
      {
        h: '8. Limitation of liability',
        p: [
          'We work to keep the service available and accurate, but we provide it "as is" and cannot promise it will always be uninterrupted or error-free. The school should check important information, such as results and fee amounts, before relying on it.',
          'To the extent allowed by law, PeopleNIT is not liable for indirect or consequential loss, and our total liability for any claim is limited to the fees the school paid us in the three months before the claim arose.',
        ],
      },
      {
        h: '9. Governing law',
        p: [
          'These terms are governed by the laws of Bangladesh. Disputes are subject to the courts of Bangladesh.',
        ],
      },
      {
        h: '10. Changes to these terms',
        p: [
          'We may update these terms. We will show the new date at the top of this page and, for important changes, notify schools in the app or by email. Continued use after a change means you accept it.',
        ],
      },
      {
        h: '11. Contact',
        p: ['[Company legal name], [Address]. Phone: [Support phone]. Email: [Support email].'],
      },
    ],
  },

  privacy: {
    title: 'Privacy Policy',
    intro:
      'This policy explains what personal data PeopleNIT SMS collects, why, and how it is protected. We handle it in line with the laws of Bangladesh, including the Personal Data Protection Ordinance 2025.',
    sections: [
      {
        h: '1. Who is responsible',
        p: [
          'For student, guardian and staff records, the school is the data controller and PeopleNIT ([Company legal name], [Address]) is the processor acting on the school\'s behalf. For school applications, demo requests and billing contacts, PeopleNIT is the controller.',
        ],
      },
      {
        h: '2. What we collect',
        ul: [
          'Student records: name, date of birth, photo, class and section, admission details, guardian links, health or character notes entered by the school.',
          'Guardian and staff records: name, phone, email, address, role, and for staff, employment and payroll details.',
          'School activity: attendance, marks and results, fees and payments, notices and messages.',
          'Account and device data: login details, IP address, browser and device type, and security logs.',
          'Billing data: the school\'s bKash or Nagad transaction IDs and invoice history.',
        ],
      },
      {
        h: '3. Why we use it',
        ul: [
          'To provide the service the school asked for: records, attendance, results, fees, notices and reports.',
          'To send SMS and email messages the school chooses to send.',
          'To bill schools, provide support, and keep the service secure and working.',
          'We do not sell personal data and we do not use students\' data for advertising.',
        ],
      },
      {
        h: '4. Children\'s data',
        p: [
          'Most of the data we hold is about children. We hold it only on behalf of schools, and only so the school can run its work. Guardians who want to see, correct or delete a child\'s data should ask the school first; the school decides, and we help the school carry it out.',
        ],
      },
      {
        h: '5. Who we share it with',
        p: ['We share data only with service providers who help us run the service, and only what they need:'],
        ul: [
          'SMS provider: phone numbers and message text, to deliver messages.',
          'Email provider (Brevo): email addresses and message content, to deliver emails.',
          'Hosting and database providers: to store and run the service.',
          'Authorities, where the law requires it.',
        ],
      },
      {
        h: '6. AI features',
        p: [
          'Some features use AI to draft text, for example notices or lesson material. To do this, the relevant school data is processed by the AI service. AI output is only a draft: a person at the school reviews and approves it before anything is sent or saved.',
        ],
      },
      {
        h: '7. How long we keep it',
        ul: [
          'Data is kept while the school\'s account is active.',
          'Records deleted in the app go to a trash bin for 30 days, then are permanently deleted.',
          'After an account closes we delete its data within a reasonable period, except records the law requires us to keep (for example billing records).',
          'A school can ask for a copy of its data (data export) at any time.',
        ],
      },
      {
        h: '8. Security',
        ul: [
          'Each school\'s data is separated from other schools.',
          'Access is controlled by roles and permissions; passwords are stored hashed, never in plain text.',
          'Connections are encrypted (HTTPS), and sign-in attempts are rate limited.',
          'We keep activity logs and back up the data. No system is perfectly secure, and we will tell affected schools if a breach puts their data at risk.',
        ],
      },
      {
        h: '9. Your rights',
        p: [
          'You can ask to access, correct or delete your personal data, or object to how it is used. For student, guardian or staff data, ask the school first, or contact us and we will pass your request to the school. For data we control, contact us directly.',
        ],
      },
      {
        h: '10. Changes and contact',
        p: [
          'We may update this policy and will show the new date above. Questions: [Company legal name], [Address]. Phone: [Support phone]. Email: [Support email].',
        ],
      },
    ],
  },

  refund: {
    title: 'Refund Policy',
    intro: 'This policy explains when PeopleNIT refunds money paid for the platform and for SMS credits.',
    sections: [
      {
        h: '1. Platform subscription',
        ul: [
          'The monthly fee is not refundable for a month in which the service was available to the school.',
          'If we billed you incorrectly (wrong amount, wrong student count, duplicate payment), we will correct it. We either refund the difference or credit it against your next invoice, whichever you prefer.',
          'Cancelling stops future invoices. It does not refund a month already used.',
        ],
      },
      {
        h: '2. SMS credits',
        ul: [
          'Credits that are already used are not refundable.',
          'Unused SMS credits are not refundable, except when the school closes its account within [X days] of buying them. In that case we refund the value of the unused credits.',
          'If we failed to deliver messages because of a fault on our side, we restore the credits for those messages.',
        ],
      },
      {
        h: '3. How to request a refund',
        p: [
          'Contact us on [Support phone] or [Support email] with the school name, the bKash or Nagad transaction ID, the amount, and the reason. A school administrator must make the request.',
        ],
      },
      {
        h: '4. Processing time',
        p: [
          'We review requests within a few working days and tell you the decision. Approved refunds are sent within [X] working days of approval.',
        ],
      },
      {
        h: '5. How refunds are paid',
        p: [
          'Refunds are paid manually by bKash or Nagad to a number the school provides, or credited to a future invoice. Mobile wallet charges, if any, are deducted by the wallet provider and are not refunded by us.',
        ],
      },
      {
        h: '6. Contact',
        p: ['[Company legal name], [Address]. Phone: [Support phone]. Email: [Support email].'],
      },
    ],
  },
  deletion: {
    title: 'Delete your account and data',
    intro: 'How to close a PeopleNIT SMS account (the website and the Android app use the same account) and what happens to the data.',
    sections: [
      {
        h: '1. Parents, students and staff',
        p: [
          'Your login is created and managed by your school or madrasa. Ask the school office to remove your account. The school can deactivate or delete it at once from Users or from the student or staff record.',
          'If the school does not respond within 15 days, email us from the phone number or email on the account and we will ask the school to act.',
        ],
      },
      {
        h: '2. Schools (the whole account)',
        p: [
          'The school\'s admin can download all data first from Data export, then ask us to close the account: email [Support email] or call [Support phone] from the admin\'s registered email or phone, with the school name.',
        ],
      },
      {
        h: '3. What is deleted and when',
        ul: [
          'A deleted user cannot sign in, and their device notifications stop at once.',
          'Records the school deletes stay in its trash for 30 days, then are permanently deleted.',
          'When a school account closes, its data is deleted within 90 days.',
          'Billing and payment records the law requires us to keep are kept for that period only.',
        ],
      },
      {
        h: '4. Contact',
        p: ['[Company legal name], [Address]. Phone: [Support phone]. Email: [Support email].'],
      },
    ],
  },
};
