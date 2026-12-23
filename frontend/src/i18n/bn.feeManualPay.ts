/**
 * P1b parent → school bKash / Nagad TrxID payments — Bangla strings. Shared
 * wording (TrxID, Paid at, Reason, …) comes from bn.manualPay.ts.
 */
export const bnFeeManualPay: Record<string, string> = {
  // Parent
  'Paid by bKash / Nagad': 'বিকাশ / নগদে দিয়েছি',
  'Submitted. The school will check your payment soon.': 'জমা হয়েছে। স্কুল শিগগিরই আপনার পেমেন্ট যাচাই করবে।',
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
  'More than the current due ({due}). Only the due is credited; the extra is flagged for refund.':
    'বর্তমান বকেয়া ({due})-এর চেয়ে বেশি। শুধু বকেয়া পর্যন্ত জমা হবে; বাড়তি টাকা ফেরতের জন্য চিহ্নিত থাকবে।',
  'Parent says they sent {amount} from {sender}.': 'অভিভাবক জানিয়েছেন {sender} থেকে {amount} পাঠানো হয়েছে।',
  'Rejected. The parent will see the reason': 'বাতিল হয়েছে। অভিভাবক কারণটি দেখতে পাবেন',
  'Reason (shown to the parent)': 'কারণ (অভিভাবককে দেখানো হবে)',
  'School bKash / Nagad numbers': 'স্কুলের বিকাশ / নগদ নম্বর',
  'Parents send fees to these numbers and then submit the TrxID for you to check.':
    'অভিভাবকরা এই নম্বরে ফি পাঠিয়ে TrxID জমা দেবেন, আপনি যাচাই করবেন।',
  'Let parents pay by bKash / Nagad and submit the TrxID': 'অভিভাবকদের বিকাশ / নগদে পরিশোধ করে TrxID জমা দিতে দিন',
  'Instructions for parents (optional)': 'অভিভাবকদের জন্য নির্দেশনা (ঐচ্ছিক)',
  'One step per line, e.g. "Use Send Money, not Cash Out".': 'প্রতি লাইনে একটি ধাপ, যেমন: "ক্যাশ আউট নয়, সেন্ড মানি করুন"।',

  // trx-receipt: TrxID format warning (parent and school forms)
  'Enter the TrxID from the payment SMS (letters and numbers only)': 'পেমেন্টের এসএমএস থেকে TrxID লিখুন (শুধু অক্ষর ও সংখ্যা)',
  "This doesn't look like a {provider} TrxID ({expected}). Check the SMS from {provider}.":
    'এটি {provider}-এর TrxID-এর মতো দেখাচ্ছে না ({expected})। {provider}-এর এসএমএসটি আবার দেখে নিন।',
  '10 letters and numbers': '১০টি অক্ষর ও সংখ্যা',
  '8 letters and numbers': '৮টি অক্ষর ও সংখ্যা',
  '10 digits': '১০টি সংখ্যা',

  // trx-receipt: payment screenshot
  'Payment screenshot (optional)': 'পেমেন্টের স্ক্রিনশট (ঐচ্ছিক)',
  'Attach payment screenshot': 'পেমেন্টের স্ক্রিনশট যুক্ত করুন',
  'Uploading… {pct}%': 'আপলোড হচ্ছে… {pct}%',
  'A photo or PDF of the payment message, up to 5 MB. It helps the school find your payment.':
    'পেমেন্ট মেসেজের ছবি বা PDF, সর্বোচ্চ ৫ MB। এতে স্কুলের পক্ষে আপনার পেমেন্ট খুঁজে পাওয়া সহজ হয়।',
  'Attach a photo or a PDF': 'একটি ছবি বা PDF যুক্ত করুন',
  'The file is larger than 5 MB': 'ফাইলটি ৫ MB-এর চেয়ে বড়',
  'Could not upload the screenshot': 'স্ক্রিনশট আপলোড করা যায়নি',
  'Screenshot attached': 'স্ক্রিনশট যুক্ত আছে',
  'Payment screenshot': 'পেমেন্টের স্ক্রিনশট',
  'Payment screenshot (PDF)': 'পেমেন্টের স্ক্রিনশট (PDF)',
  'Open payment screenshot': 'পেমেন্টের স্ক্রিনশট খুলুন',
  'Open full size': 'পূর্ণ আকারে খুলুন',

  // trx-receipt: staff flag
  'Check TrxID': 'TrxID যাচাই করুন',
  "This TrxID doesn't look like a usual {provider} TrxID. Check it carefully in the statement.":
    'এই TrxID সাধারণ {provider} TrxID-এর মতো নয়। স্টেটমেন্টে ভালো করে মিলিয়ে দেখুন।',
};
