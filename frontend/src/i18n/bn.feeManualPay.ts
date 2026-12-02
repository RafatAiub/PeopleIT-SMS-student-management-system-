/**
 * P1b parent → school bKash / Nagad TrxID payments — Bangla strings. Shared
 * wording (TrxID, Paid at, Reason, …) comes from bn.manualPay.ts.
 */
export const bnFeeManualPay: Record<string, string> = {
  // Parent
  'Paid by bKash / Nagad': 'বিকাশ / নগদে দিয়েছি',
  'Submitted — the school will check your payment soon.': 'জমা হয়েছে — স্কুল শিগগিরই আপনার পেমেন্ট যাচাই করবে।',
  "School's {provider} number": 'স্কুলের {provider} নম্বর',
  'Use Send Money. Write the invoice number {n} as the reference.': 'সেন্ড মানি ব্যবহার করুন। রেফারেন্সে ইনভয়েস নম্বর {n} লিখুন।',
  '10 letters/digits': '১০টি অক্ষর/সংখ্যা',
  '8–10 letters/digits': '৮–১০টি অক্ষর/সংখ্যা',
  '8–12 digits': '৮–১২টি সংখ্যা',

  // Staff
  'bKash / Nagad TrxIDs': 'বিকাশ / নগদ TrxID',
  'Parents cannot send bKash / Nagad TrxIDs yet': 'অভিভাবকরা এখনো বিকাশ / নগদ TrxID পাঠাতে পারবেন না',
  "Add the school's bKash or Nagad number and switch it on. Parents then see the number on their fee page.":
    'স্কুলের বিকাশ বা নগদ নম্বর যোগ করে চালু করুন। তারপর অভিভাবকরা তাঁদের ফি পেজে নম্বরটি দেখতে পাবেন।',
  'Parent bKash / Nagad payments': 'অভিভাবকদের বিকাশ / নগদ পেমেন্ট',
  'More than the current due ({due}) — only the due is credited; the extra is flagged for refund.':
    'বর্তমান বকেয়া ({due})-এর চেয়ে বেশি — শুধু বকেয়া পর্যন্ত জমা হবে; বাড়তি টাকা ফেরতের জন্য চিহ্নিত থাকবে।',
  'Parent says they sent {amount} from {sender}.': 'অভিভাবক জানিয়েছেন {sender} থেকে {amount} পাঠানো হয়েছে।',
  'Rejected — the parent will see the reason': 'বাতিল হয়েছে — অভিভাবক কারণটি দেখতে পাবেন',
  'Reason (shown to the parent)': 'কারণ (অভিভাবককে দেখানো হবে)',
  'School bKash / Nagad numbers': 'স্কুলের বিকাশ / নগদ নম্বর',
  'Parents send fees to these numbers and then submit the TrxID for you to check.':
    'অভিভাবকরা এই নম্বরে ফি পাঠিয়ে TrxID জমা দেবেন, আপনি যাচাই করবেন।',
  'Let parents pay by bKash / Nagad and submit the TrxID': 'অভিভাবকদের বিকাশ / নগদে পরিশোধ করে TrxID জমা দিতে দিন',
  'Instructions for parents (optional)': 'অভিভাবকদের জন্য নির্দেশনা (ঐচ্ছিক)',
  'One step per line, e.g. "Use Send Money, not Cash Out".': 'প্রতি লাইনে একটি ধাপ, যেমন: "ক্যাশ আউট নয়, সেন্ড মানি করুন"।',
};
