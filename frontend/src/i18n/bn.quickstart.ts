/**
 * Day 1 quick start (type → ready template → first student → attendance / fee),
 * the reordered setup checklist and the dashboard card — Bangla strings.
 * Spread at the START of the main dictionary (bn.ts), so a key that already
 * exists there wins.
 */
export const bnQuickstart: Record<string, string> = {
  // Kinds and templates (quickStart.logic.ts)
  'School': 'স্কুল',
  'Madrasa': 'মাদ্রাসা',
  'Both': 'দুটোই',
  'Coaching centre': 'কোচিং সেন্টার',
  'Primary or high school, Play to Class 10': 'প্রাথমিক বা উচ্চ বিদ্যালয়, প্লে থেকে দশম শ্রেণি',
  'Alia (Ibtedayi, Dakhil) or Qawmi / Hifz. Turns on Madrasa mode.': 'আলিয়া (ইবতেদায়ি, দাখিল) বা কওমি / হিফজ। মাদ্রাসা মোড চালু হবে।',
  'A school with a madrasa wing: Madrasa mode on': 'মাদ্রাসা শাখাসহ স্কুল: মাদ্রাসা মোড চালু',
  'Batches such as SSC Batch and HSC Batch': 'এসএসসি ব্যাচ, এইচএসসি ব্যাচের মতো ব্যাচ',
  'Play to Class 10': 'প্লে থেকে দশম শ্রেণি',
  'Primary only (Play to Class 5)': 'শুধু প্রাথমিক (প্লে থেকে পঞ্চম শ্রেণি)',
  'High school only (Class 6 to 10)': 'শুধু মাধ্যমিক (ষষ্ঠ থেকে দশম শ্রেণি)',
  'Alia madrasa (Ibtedayi 1 to Dakhil 10)': 'আলিয়া মাদ্রাসা (ইবতেদায়ি ১ থেকে দাখিল ১০)',
  'Qawmi / Hifz (Nurani, Nazera, Hifz, Kitab)': 'কওমি / হিফজ (নূরানি, নাজেরা, হিফজ, কিতাব)',
  'SSC, HSC and admission batches': 'এসএসসি, এইচএসসি ও ভর্তি ব্যাচ',

  // Guided next steps
  'Add your first student': 'আপনার প্রথম শিক্ষার্থী যোগ করুন',
  'Add one student, or import your list from Excel.': 'একজন শিক্ষার্থী যোগ করুন, বা এক্সেল থেকে পুরো তালিকা আনুন।',
  'Take attendance': 'হাজিরা নিন',
  'Mark today’s attendance for one class.': 'একটি শ্রেণির আজকের হাজিরা দিন।',
  'Collect a fee': 'একটি ফি আদায় করুন',
  'Take one payment and print the receipt.': 'একটি পেমেন্ট নিন এবং রসিদ প্রিন্ট করুন।',

  // Setup checklist (backend onboarding.logic.ts titles)
  'Add students': 'শিক্ষার্থী যোগ করুন',

  // Quick start page
  'Quick start': 'দ্রুত শুরু',
  'Quick start steps': 'দ্রুত শুরুর ধাপ',
  'Type of institution': 'প্রতিষ্ঠানের ধরন',
  'Ready template': 'তৈরি টেমপ্লেট',
  'First student': 'প্রথম শিক্ষার্থী',
  'Next steps': 'পরের ধাপ',
  'Could not load the quick start': 'দ্রুত শুরু লোড করা যায়নি',
  'Your classes, subjects and fee heads are ready': 'আপনার শ্রেণি, বিষয় ও ফি খাত তৈরি',
  'Could not set up the template. Please try again.': 'টেমপ্লেট সেট করা যায়নি। আবার চেষ্টা করুন।',
  'Get to your first student in a few minutes. You can change everything later.': 'কয়েক মিনিটে প্রথম শিক্ষার্থী পর্যন্ত পৌঁছান। পরে সবকিছু বদলাতে পারবেন।',
  'What kind of institution is this?': 'এটি কোন ধরনের প্রতিষ্ঠান?',
  'We use this to suggest your classes, subjects and fee heads.': 'এটি দেখে আমরা আপনার শ্রেণি, বিষয় ও ফি খাত সাজিয়ে দিই।',
  'Confirm your ready template': 'তৈরি টেমপ্লেট নিশ্চিত করুন',
  'We add only what is missing. Classes you already have are kept and never duplicated.': 'শুধু যা নেই তা যোগ হবে। আগের শ্রেণিগুলো যেমন আছে থাকবে, দ্বিগুণ হবে না।',
  'Which classes do you teach?': 'আপনি কোন শ্রেণিগুলো পড়ান?',
  'Classes': 'শ্রেণি',
  'Sections in each class': 'প্রতি শ্রেণিতে সেকশন',
  'Subjects': 'বিষয়',
  'Fee heads': 'ফি খাত',
  'Session year': 'সেশন বছর',
  'You already have a session ({label}); we keep it.': 'আপনার একটি সেশন ({label}) আগে থেকেই আছে; সেটিই থাকবে।',
  '{label} (January to December), set as the current session': '{label} (জানুয়ারি থেকে ডিসেম্বর), বর্তমান সেশন হিসেবে',
  'Monthly tuition amount (optional)': 'মাসিক বেতনের পরিমাণ (ঐচ্ছিক)',
  'Enter an amount in taka, for example 800': 'টাকায় পরিমাণ লিখুন, যেমন ৮০০',
  'Other fee amounts start at 0. Set them on the Fees page.': 'অন্য ফি-গুলো ০ দিয়ে শুরু হবে। ফি পাতায় পরিমাণ ঠিক করুন।',
  'Set up my classes': 'আমার শ্রেণিগুলো তৈরি করুন',
  'Added {c} classes, {s} sections, {sub} subjects and {f} fee heads.': '{c}টি শ্রেণি, {s}টি সেকশন, {sub}টি বিষয় ও {f}টি ফি খাত যোগ হয়েছে।',
  'Already there, kept as is: {names}.': 'আগে থেকেই ছিল, যেমন ছিল রাখা হয়েছে: {names}।',
  'Add or import your first student': 'প্রথম শিক্ষার্থী যোগ বা ইমপোর্ট করুন',
  'Add one student now, or bring in your whole list from Excel.': 'এখন একজন শিক্ষার্থী যোগ করুন, বা এক্সেল থেকে পুরো তালিকা আনুন।',
  'Add student': 'শিক্ষার্থী যোগ করুন',
  'Name, class, section and guardian phone.': 'নাম, শ্রেণি, সেকশন ও অভিভাবকের ফোন।',
  'Import from Excel': 'এক্সেল থেকে ইমপোর্ট',
  'Download the sample sheet, fill it in, upload it.': 'নমুনা শিট নামান, পূরণ করুন, আপলোড করুন।',
  'Your first day': 'আপনার প্রথম দিন',
  'Each step ticks itself once you have done it.': 'কাজটি করা হলে ধাপটি নিজে থেকেই টিক হয়ে যাবে।',
  'Fees are part of the paid plan. Try everything free for 30 days, no card needed.': 'ফি পেইড প্ল্যানের অংশ। ৩০ দিন সবকিছু বিনামূল্যে ব্যবহার করুন, কার্ড লাগবে না।',
  'Open': 'খুলুন',
  'Open setup wizard': 'সেটআপ উইজার্ড খুলুন',
  'Go to dashboard': 'ড্যাশবোর্ডে যান',

  // Dashboard card + setup wizard links
  'Set up your school in a few minutes': 'কয়েক মিনিটে আপনার প্রতিষ্ঠান সেট আপ করুন',
  'Pick School, Madrasa or Coaching centre. We add ready classes, subjects and fee heads, then you add your first student.':
    'স্কুল, মাদ্রাসা বা কোচিং সেন্টার বেছে নিন। আমরা তৈরি শ্রেণি, বিষয় ও ফি খাত যোগ করব, তারপর আপনি প্রথম শিক্ষার্থী যোগ করবেন।',
  'Start quick setup': 'দ্রুত সেটআপ শুরু করুন',
  'Use a ready template': 'তৈরি টেমপ্লেট ব্যবহার করুন',
  'Classes, sections, subjects, fee heads and the session for a school, madrasa or coaching centre in one step.':
    'স্কুল, মাদ্রাসা বা কোচিং সেন্টারের শ্রেণি, সেকশন, বিষয়, ফি খাত ও সেশন এক ধাপে।',
  'Open quick start': 'দ্রুত শুরু খুলুন',
};
