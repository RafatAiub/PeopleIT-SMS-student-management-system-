/**
 * Track F (remaining UAT bugs) — Bangla strings. Spread at the START of the
 * main dictionary (bn.ts), so a key that already exists there wins.
 */
export const bnUatFix: Record<string, string> = {
  // B007 exam routine for students and guardians
  'Exam routine': 'পরীক্ষার রুটিন',
  'Dates and times of upcoming exams for your class.': 'আপনার শ্রেণির পরীক্ষার তারিখ ও সময়।',
  'Could not load the exam routine.': 'পরীক্ষার রুটিন লোড করা যায়নি।',
  'No student is linked to this account.': 'এই অ্যাকাউন্টের সাথে কোনো শিক্ষার্থী যুক্ত নেই।',
  'No exam routine has been published for this class yet.': 'এই শ্রেণির পরীক্ষার রুটিন এখনও প্রকাশ করা হয়নি।',
  'Total marks': 'পূর্ণ নম্বর',
  // B047 staff home without the school overview
  'Welcome, {name}': 'স্বাগতম, {name}',
  'Use the menu to open the pages your role can use.': 'আপনার ভূমিকায় যে পাতাগুলো খোলা যায়, সেগুলো মেনু থেকে খুলুন।',
  // B078 admin resets sign-in
  'Reset password': 'পাসওয়ার্ড রিসেট করুন',
  'Turn off two-step verification': 'দুই ধাপের যাচাই বন্ধ করুন',
  'Turn off': 'বন্ধ করুন',
  'Two-step verification is off. They can sign in with their password and turn it on again.': 'দুই ধাপের যাচাই বন্ধ হয়েছে। তিনি পাসওয়ার্ড দিয়ে সাইন ইন করে আবার চালু করতে পারবেন।',
  'Could not reset. Try again.': 'রিসেট করা যায়নি। আবার চেষ্টা করুন।',
  'Turn off two-step verification for {name}? Their backup codes stop working and they are signed out on every device.': '{name}-এর দুই ধাপের যাচাই বন্ধ করবেন? তাঁর ব্যাকআপ কোড আর কাজ করবে না এবং সব ডিভাইস থেকে সাইন আউট হয়ে যাবেন।',
  'Give {name} a new password? Their old password stops working and they are signed out on every device.': '{name}-কে নতুন পাসওয়ার্ড দেবেন? পুরোনো পাসওয়ার্ড আর কাজ করবে না এবং সব ডিভাইস থেকে সাইন আউট হয়ে যাবেন।',
  'New password': 'নতুন পাসওয়ার্ড',
  'Share this password with {name}. It is shown only once.': 'এই পাসওয়ার্ডটি {name}-কে জানান। এটি একবারই দেখানো হবে।',
  'Copied': 'কপি হয়েছে',
  'Copy': 'কপি',
  // B102/B010 guardian dashboard tiles
  'Attendance: {name}': 'উপস্থিতি: {name}',
  'Fees due: {name}': 'বকেয়া ফি: {name}',
  'All unpaid invoices of this child. Family total is on My family.': 'এই সন্তানের সব অপরিশোধিত ইনভয়েস। পরিবারের মোট হিসাব "আমার পরিবার" পাতায়।',
  'Active notices from the school': 'স্কুলের চালু নোটিশ',
  'All Paid': 'সব পরিশোধিত',
  'Nothing owed': 'কোনো বকেয়া নেই',
  // B011
  'Notes from the school': 'স্কুলের নির্দেশনা',
  // B018 / B005
  'My Fees': 'আমার ফি',
  'Invoices & payments': 'ইনভয়েস ও পেমেন্ট',
  'Verification pending (TrxID {trx}). The school office will check it and send a receipt.': 'যাচাই বাকি (TrxID {trx})। স্কুল অফিস যাচাই করে রসিদ পাঠাবে।',
  // B058/B117
  "You don't have access to that page.": 'এই পাতায় আপনার প্রবেশাধিকার নেই।',
  // --- fix/uat-minor ---
  // B115 family help article
  'Use the parent and student portal': 'অভিভাবক ও শিক্ষার্থী পোর্টাল ব্যবহার',
  'See results, attendance, notices and fees, and book a meeting with a teacher.': 'ফলাফল, উপস্থিতি, নোটিশ ও ফি দেখুন এবং শিক্ষকের সাথে মিটিং বুক করুন।',
};
