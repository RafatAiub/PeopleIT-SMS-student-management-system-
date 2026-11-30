/**
 * Legal pages: Bangla for the UI chrome (titles, banner, consent line, footer
 * links). The long legal text itself lives in legalContent.en.ts / .bn.ts and
 * is picked by language, not through t(). Spread into bn.ts.
 */
export const bnLegal: Record<string, string> = {
  'Terms of Service': 'সেবার শর্তাবলি',
  'Privacy Policy': 'গোপনীয়তা নীতি',
  'Refund Policy': 'ফেরত নীতি',
  'Terms': 'শর্তাবলি',
  'Privacy': 'গোপনীয়তা',
  'Refunds': 'ফেরত',
  'Last updated': 'সর্বশেষ হালনাগাদ',
  'Draft — under legal review': 'খসড়া — আইনি পর্যালোচনার অধীনে',
  'Back to Login': 'লগইনে ফিরুন',
  'I agree to the {terms} and {privacy}': 'আমি {terms} ও {privacy} মেনে নিচ্ছি',
  'Please accept the Terms and Privacy Policy to continue': 'চালিয়ে যেতে শর্তাবলি ও গোপনীয়তা নীতি মেনে নিন',
};
