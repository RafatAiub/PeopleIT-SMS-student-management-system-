/**
 * Track E (record pages) — Bangla strings for the staff/teacher record page
 * (/staff/:userId), the list links to it and the student Associations panel.
 * Spread near the start of bn.ts, so a key that already exists there wins.
 */
export const bnRecordPages: Record<string, string> = {
  // Lists
  'View record': 'রেকর্ড দেখুন',

  // Page + errors
  'Classes & subjects': 'শ্রেণি ও বিষয়',
  'You cannot open this record': 'আপনি এই রেকর্ডটি খুলতে পারবেন না',
  'Only admins and staff with the Staff view right can open other people’s records. You can always open your own.':
    'শুধু অ্যাডমিন এবং কর্মী দেখার অনুমতি থাকা কর্মীরা অন্যদের রেকর্ড খুলতে পারেন। নিজের রেকর্ড আপনি সবসময় খুলতে পারবেন।',
  'Staff member not found': 'কর্মী পাওয়া যায়নি',
  'This person is not a teacher or staff member of your school.': 'এই ব্যক্তি আপনার প্রতিষ্ঠানের শিক্ষক বা কর্মী নন।',
  'Could not load this record': 'রেকর্ডটি লোড করা যায়নি',
  'Your staff record': 'আপনার কর্মী রেকর্ড',
  'Staff record': 'কর্মী রেকর্ড',
  'Staff record sections': 'কর্মী রেকর্ডের অংশসমূহ',

  // Overview
  'Current address': 'বর্তমান ঠিকানা',
  'Last login': 'শেষ লগইন',
  'Employee ID': 'কর্মী আইডি',
  'Joining date': 'যোগদানের তারিখ',
  'Staff status': 'কর্মীর অবস্থা',
  'Qualification': 'শিক্ষাগত যোগ্যতা',
  'Subject expertise': 'বিষয়ে দক্ষতা',
  'Can manage students': 'শিক্ষার্থী ব্যবস্থাপনা করতে পারেন',
  'Base salary': 'মূল বেতন',
  "Father's name": 'পিতার নাম',
  "Mother's name": 'মাতার নাম',
  'NID number': 'এনআইডি নম্বর',
  'Employment type': 'চাকরির ধরন',
  'First joining date': 'প্রথম যোগদানের তারিখ',
  'MPO status': 'এমপিও অবস্থা',
  'MPO index number': 'এমপিও ইনডেক্স নম্বর',
  'Pay scale grade': 'বেতন স্কেলের গ্রেড',
  'Bank name': 'ব্যাংকের নাম',
  'Bank branch': 'ব্যাংকের শাখা',
  'Account number': 'অ্যাকাউন্ট নম্বর',
  'Passing year': 'পাসের সাল',

  // Classes & subjects
  'Class teacher of': 'শ্রেণি শিক্ষক যে শাখার',
  'Subjects taught': 'পড়ানো বিষয়',
  'Periods per week': 'সাপ্তাহিক পিরিয়ড',
  'Not a class teacher of any section.': 'কোনো শাখার শ্রেণি শিক্ষক নন।',
  'Subjects (from the timetable)': 'বিষয় (রুটিন থেকে)',
  'No timetable periods are assigned yet.': 'এখনো কোনো রুটিন পিরিয়ড দেওয়া হয়নি।',

  // Attendance
  'This month ({month})': 'এই মাস ({month})',
  'Late / half-day': 'দেরি / অর্ধদিবস',
  'On leave': 'ছুটিতে',
  'No attendance marked this month': 'এ মাসে কোনো উপস্থিতি দেওয়া হয়নি',
  'Days marked on the staff attendance register appear here.': 'কর্মী উপস্থিতি খাতায় দেওয়া দিনগুলো এখানে দেখা যাবে।',
  'Check-in': 'আগমন',
  'Check-out': 'প্রস্থান',

  // Leave
  'Leave balance {year}': 'ছুটির ব্যালান্স {year}',
  '{n} left': '{n} দিন বাকি',
  '{used} of {total} days used': '{total} দিনের মধ্যে {used} দিন নেওয়া হয়েছে',
  '{n} pending': '{n} দিন অপেক্ষমাণ',
  'No leave requests': 'কোনো ছুটির আবেদন নেই',
  'Leave applied for by this person appears here.': 'এই ব্যক্তির ছুটির আবেদন এখানে দেখা যাবে।',
  'Leave type': 'ছুটির ধরন',
  'Days': 'দিন',
  'Open leave requests': 'ছুটির আবেদন খুলুন',

  // Payroll
  'Paid (last 12 records)': 'পরিশোধিত (শেষ ১২টি রেকর্ড)',
  'No payroll records yet.': 'এখনো কোনো বেতন রেকর্ড নেই।',
  'Net pay': 'নিট বেতন',
  'Open HR & payroll': 'এইচআর ও বেতন খুলুন',

  // Role / option labels shown through t(variable)
  'Admin': 'অ্যাডমিন',
  'Teacher': 'শিক্ষক',
  'Accountant': 'হিসাবরক্ষক',
  'Librarian': 'গ্রন্থাগারিক',
  'Transport officer': 'পরিবহন কর্মকর্তা',
  'Management': 'ব্যবস্থাপনা',
  'Male': 'পুরুষ',
  'Female': 'নারী',
  'Permanent': 'স্থায়ী',
  'Part time': 'খণ্ডকালীন',
  'Guest': 'অতিথি',
  'Contract': 'চুক্তিভিত্তিক',
  'Non-MPO': 'নন-এমপিও',
  'Government': 'সরকারি',
  'Father': 'পিতা',
  'Mother': 'মাতা',
  'Guardian': 'অভিভাবক',

  // Student associations panel
  'Associations': 'সম্পর্কিত তথ্য',
  'Could not load associations.': 'সম্পর্কিত তথ্য লোড করা যায়নি।',
  'Class teacher': 'শ্রেণি শিক্ষক',
  'No class teacher assigned': 'কোনো শ্রেণি শিক্ষক দেওয়া হয়নি',
  'Not in a section yet': 'এখনো কোনো শাখায় নেই',
  'No family yet': 'এখনো কোনো পরিবার নেই',
  'Sibling': 'ভাইবোন',
  'No siblings in this school': 'এই প্রতিষ্ঠানে কোনো ভাইবোন নেই',
  'Admissions enquiry': 'ভর্তি অনুসন্ধান',
  'Not converted from an enquiry': 'অনুসন্ধান থেকে ভর্তি হয়নি',
};
