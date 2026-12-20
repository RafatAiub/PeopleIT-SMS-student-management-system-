/**
 * Phone bottom bar + parent loop (gap review C-mobile and D) — Bangla strings.
 * Spread at the START of the main dictionary (bn.ts), so a key that already
 * exists there wins.
 */
export const bnMobileNav: Record<string, string> = {
  // Bottom bar
  'Quick navigation': 'দ্রুত নেভিগেশন',
  'Home': 'হোম',
  'More': 'আরও',
  'Attendance': 'উপস্থিতি',
  'Fees': 'ফি',
  'Collect fee': 'ফি আদায়',
  'Dues': 'বকেয়া',
  'Invoices': 'ইনভয়েস',
  'Students': 'শিক্ষার্থী',
  'Marks': 'নম্বর',
  'Results': 'ফলাফল',
  'Notices': 'নোটিশ',
  'Messages': 'বার্তা',
  'Library': 'লাইব্রেরি',
  'Transport': 'পরিবহন',
  'Reports': 'রিপোর্ট',
  'Analytics': 'বিশ্লেষণ',
  'Timetable': 'রুটিন',
  'My family': 'আমার পরিবার',
  'Lessons': 'পাঠ',
  'Schools': 'স্কুলসমূহ',
  'Applications': 'আবেদন',
  'Billing': 'বিলিং',
  'Upgrade to unlock': 'আনলক করতে আপগ্রেড করুন',

  // Attendance quick path
  'Mark all present': 'সবাইকে উপস্থিত করুন',
  '{a} absent · {u} unmarked, saved as Present': '{a} জন অনুপস্থিত · {u} জন চিহ্নহীন, উপস্থিত হিসেবে সংরক্ষিত হবে',

  // Parent loop — absence SMS
  '{n} absent today — send SMS to their parents?': 'আজ {n} জন অনুপস্থিত — তাদের অভিভাবকদের এসএমএস পাঠাবেন?',
  'Parents already got an in-app notice. SMS reaches parents who do not use the app.': 'অভিভাবকরা অ্যাপে নোটিশ পেয়ে গেছেন। যাঁরা অ্যাপ ব্যবহার করেন না, এসএমএস তাঁদের কাছে পৌঁছায়।',
  'Could not check SMS credits right now.': 'এই মুহূর্তে এসএমএস ক্রেডিট দেখা যায়নি।',
  '{n} parent phone numbers on file.': '{n}টি অভিভাবকের ফোন নম্বর আছে।',
  'Send SMS': 'এসএমএস পাঠান',
  'Not now': 'এখন না',
  'SMS queued for the parents of {n} absent students': '{n} জন অনুপস্থিত শিক্ষার্থীর অভিভাবকদের জন্য এসএমএস পাঠানোর তালিকায় রাখা হয়েছে',
  'Could not send the SMS': 'এসএমএস পাঠানো যায়নি',

  // Shared SMS status
  'SMS is not included in your plan.': 'আপনার প্ল্যানে এসএমএস নেই।',
  'See plans': 'প্ল্যান দেখুন',
  'Ask your school admin to upgrade.': 'আপগ্রেড করতে স্কুলের অ্যাডমিনকে বলুন।',
  'About {n} SMS (1 credit each for a short message).': 'প্রায় {n}টি এসএমএস (ছোট বার্তায় প্রতিটিতে ১ ক্রেডিট)।',
  'SMS credits left: {n}': 'বাকি এসএমএস ক্রেডিট: {n}',
  'Not enough for everyone.': 'সবার জন্য যথেষ্ট নয়।',
  'Buy credits': 'ক্রেডিট কিনুন',
  'SMS sending is switched off on this server; messages will be logged, not sent.': 'এই সার্ভারে এসএমএস পাঠানো বন্ধ; বার্তাগুলো শুধু লগে থাকবে, পাঠানো হবে না।',

  // Parent loop — results published
  'Results published — notify parents?': 'ফলাফল প্রকাশিত — অভিভাবকদের জানাবেন?',
  'Notify parents': 'অভিভাবকদের জানান',
  'Notified the families of {n} students': '{n} জন শিক্ষার্থীর পরিবারকে জানানো হয়েছে',
  'Could not notify parents': 'অভিভাবকদের জানানো যায়নি',
  'Could not load who will be notified.': 'কাদের জানানো হবে তা লোড করা যায়নি।',
  'No marks are entered for this exam yet, so there is nobody to notify.': 'এই পরীক্ষার কোনো নম্বর এখনও দেওয়া হয়নি, তাই জানানোর মতো কেউ নেই।',
  '{s} students and their parents ({r} accounts) get an in-app notice and an email.': '{s} জন শিক্ষার্থী ও তাদের অভিভাবকরা ({r}টি অ্যাকাউন্ট) অ্যাপে নোটিশ ও ইমেইল পাবেন।',
  'Also send SMS': 'এসএমএসও পাঠান',
  '{n} phone numbers on file.': '{n}টি ফোন নম্বর আছে।',

  // Parent loop — honest SMS counts (plan before Send, result after)
  '{n} will get an SMS now': '{n} জন এখন এসএমএস পাবেন',
  '{n} already texted earlier (not sent again)': '{n} জনকে আগেই এসএমএস পাঠানো হয়েছে (আবার পাঠানো হবে না)',
  '{n} skipped: no phone number': '{n} জন বাদ: ফোন নম্বর নেই',
  '{n} skipped: turned off SMS': '{n} জন বাদ: এসএমএস বন্ধ রেখেছেন',
  '{n} blocked: not enough SMS credits': '{n} জন আটকে আছে: যথেষ্ট এসএমএস ক্রেডিট নেই',
  '{n} SMS sent to the queue': '{n}টি এসএমএস পাঠানোর তালিকায় গেছে',
  '{n} already texted earlier': '{n} জনকে আগেই এসএমএস পাঠানো হয়েছে',
  'Delivery reports appear on the SMS Credits page.': 'ডেলিভারি রিপোর্ট এসএমএস ক্রেডিট পাতায় দেখা যাবে।',
  'Done': 'সম্পন্ন',
};
