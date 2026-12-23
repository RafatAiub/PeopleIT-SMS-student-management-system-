/**
 * School groups (track school-groups) — Bangla strings. Spread near the start
 * of the main dictionary (bn.ts), so a key that already exists there wins.
 *
 * Terms: group গ্রুপ, trust ট্রাস্ট, invite আমন্ত্রণ, share শেয়ার,
 * summary numbers সারসংক্ষেপ সংখ্যা, member সদস্য.
 */
export const bnSchoolGroups: Record<string, string> = {
  // Navigation + pages
  'School groups': 'স্কুল গ্রুপ',
  'Group dashboard': 'গ্রুপ ড্যাশবোর্ড',
  'Summary numbers from the schools that agreed to share them with your group. Counts and totals only, no student or staff records.':
    'যেসব স্কুল আপনার গ্রুপের সাথে শেয়ার করতে রাজি হয়েছে, তাদের সারসংক্ষেপ সংখ্যা। শুধু গণনা ও মোট অঙ্ক, কোনো শিক্ষার্থী বা স্টাফের তথ্য নয়।',
  'You are not in a school group': 'আপনি কোনো স্কুল গ্রুপে নেই',
  'The PeopleNIT team adds group members. Ask them if your trust or chain needs one.':
    'গ্রুপের সদস্য যোগ করে PeopleNIT টিম। আপনার ট্রাস্ট বা প্রতিষ্ঠান-শৃঙ্খলের জন্য দরকার হলে তাদের জানান।',
  Group: 'গ্রুপ',
  From: 'থেকে',
  To: 'পর্যন্ত',
  'Money collected and admissions: {from} to {to}': 'আদায় ও ভর্তি: {from} থেকে {to}',
  'Attendance today': 'আজকের উপস্থিতি',
  Collected: 'আদায়',
  Outstanding: 'বকেয়া',
  Overdue: 'মেয়াদোত্তীর্ণ বকেয়া',
  Admissions: 'ভর্তি',
  Staff: 'স্টাফ',
  Students: 'শিক্ষার্থী',
  School: 'স্কুল',
  Schools: 'স্কুলসমূহ',
  Total: 'মোট',
  '{n} schools': '{n}টি স্কুল',
  'No school is sharing yet': 'এখনো কোনো স্কুল শেয়ার করছে না',
  'A school appears here once its admin accepts the invitation in Settings.':
    'স্কুলের অ্যাডমিন সেটিংসে আমন্ত্রণ গ্রহণ করলে স্কুলটি এখানে দেখা যাবে।',

  // Settings card (school admin)
  'Share summary numbers with {name}?': '{name}-এর সাথে সারসংক্ষেপ সংখ্যা শেয়ার করবেন?',
  'Sharing since {date}': '{date} থেকে শেয়ার করা হচ্ছে',
  'Invited {date}': 'আমন্ত্রণ {date}',
  "Shared: total students, staff, today's attendance %, fees collected, outstanding and overdue, admissions. Never names, phone numbers or any student or staff record. You can leave at any time.":
    'যা শেয়ার হবে: মোট শিক্ষার্থী, স্টাফ, আজকের উপস্থিতির হার, ফি আদায়, বকেয়া ও মেয়াদোত্তীর্ণ বকেয়া, ভর্তি। কোনো নাম, ফোন নম্বর বা শিক্ষার্থী-স্টাফের তথ্য কখনো নয়। যেকোনো সময় বেরিয়ে আসতে পারবেন।',
  'Who sees the numbers': 'সংখ্যাগুলো কারা দেখবেন',
  'Accept and share': 'গ্রহণ করে শেয়ার করুন',
  Decline: 'প্রত্যাখ্যান',
  'Leave group': 'গ্রুপ ছাড়ুন',
  'Leave {name}?': '{name} ছেড়ে দেবেন?',
  'Share numbers with {name}?': '{name}-এর সাথে সংখ্যা শেয়ার করবেন?',
  "Group members stop seeing your school's numbers right away. The group can invite you again later.":
    'গ্রুপের সদস্যরা সাথে সাথে আপনার স্কুলের সংখ্যা দেখা বন্ধ হয়ে যাবে। পরে গ্রুপ আবার আমন্ত্রণ জানাতে পারবে।',
  "Group members will see your school's summary numbers (counts and money totals). You can leave at any time.":
    'গ্রুপের সদস্যরা আপনার স্কুলের সারসংক্ষেপ সংখ্যা (গণনা ও টাকার মোট অঙ্ক) দেখবেন। যেকোনো সময় বেরিয়ে আসতে পারবেন।',
  'Your school now shares summary numbers with {name}': 'আপনার স্কুল এখন {name}-এর সাথে সারসংক্ষেপ সংখ্যা শেয়ার করছে',
  'Invitation declined': 'আমন্ত্রণ প্রত্যাখ্যান করা হয়েছে',
  'Your school left {name}. Nothing is shared any more.': 'আপনার স্কুল {name} ছেড়ে দিয়েছে। আর কিছুই শেয়ার হচ্ছে না।',
  'Could not save. Try again.': 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।',

  // Super admin portal
  'Group schools of one trust or chain. Members see summary numbers of the schools that accept, never student or staff records.':
    'একই ট্রাস্ট বা প্রতিষ্ঠান-শৃঙ্খলের স্কুলগুলো এক গ্রুপে রাখুন। সদস্যরা শুধু সম্মত স্কুলগুলোর সারসংক্ষেপ সংখ্যা দেখবেন, কোনো শিক্ষার্থী বা স্টাফের তথ্য নয়।',
  'New group': 'নতুন গ্রুপ',
  'e.g. Al-Huda Schools Trust': 'যেমন: আল-হুদা স্কুলস ট্রাস্ট',
  Create: 'তৈরি করুন',
  'Group created': 'গ্রুপ তৈরি হয়েছে',
  'No groups yet': 'এখনো কোনো গ্রুপ নেই',
  '{a} sharing · {i} invited · {m} members': '{a}টি শেয়ার করছে · {i}টি আমন্ত্রিত · {m} জন সদস্য',
  'Group name': 'গ্রুপের নাম',
  'Save name': 'নাম সংরক্ষণ',
  Saved: 'সংরক্ষিত',
  'Delete group': 'গ্রুপ মুছুন',
  'Delete {name}?': '{name} মুছবেন?',
  'Members lose the group dashboard. Schools stop sharing. Nothing in any school is deleted.':
    'সদস্যরা আর গ্রুপ ড্যাশবোর্ড পাবেন না, স্কুলগুলোর শেয়ার বন্ধ হবে। কোনো স্কুলের কিছুই মুছবে না।',
  'Group deleted': 'গ্রুপ মুছে ফেলা হয়েছে',
  'A school is invited first. Its admin accepts or declines in Settings and can leave at any time.':
    'প্রথমে স্কুলকে আমন্ত্রণ জানানো হয়। স্কুলের অ্যাডমিন সেটিংসে গ্রহণ বা প্রত্যাখ্যান করেন এবং যেকোনো সময় বেরিয়ে আসতে পারেন।',
  'Invite a school': 'স্কুলকে আমন্ত্রণ জানান',
  'Search by school name': 'স্কুলের নাম দিয়ে খুঁজুন',
  'Searching…': 'খোঁজা হচ্ছে…',
  'No school found': 'কোনো স্কুল পাওয়া যায়নি',
  Invite: 'আমন্ত্রণ',
  'Invite again': 'আবার আমন্ত্রণ',
  'Already in group': 'ইতিমধ্যে গ্রুপে আছে',
  'School invited': 'স্কুলকে আমন্ত্রণ জানানো হয়েছে',
  'School removed': 'স্কুল সরানো হয়েছে',
  'No schools yet': 'এখনো কোনো স্কুল নেই',
  Invited: 'আমন্ত্রিত',
  Sharing: 'শেয়ার করছে',
  Declined: 'প্রত্যাখ্যাত',
  Left: 'বেরিয়ে গেছে',
  'Remove {name}': '{name} সরান',
  Members: 'সদস্য',
  "Existing staff accounts (for example a trust chairman's login). They see the group dashboard; their own school is unaffected.":
    'বিদ্যমান স্টাফ অ্যাকাউন্ট (যেমন ট্রাস্টের চেয়ারম্যানের লগইন)। তারা গ্রুপ ড্যাশবোর্ড দেখবেন; তাদের নিজের স্কুলে কোনো পরিবর্তন হবে না।',
  'Email of an existing staff account': 'বিদ্যমান স্টাফ অ্যাকাউন্টের ইমেইল',
  'Add member': 'সদস্য যোগ করুন',
  'Member added': 'সদস্য যোগ হয়েছে',
  'Member removed': 'সদস্য সরানো হয়েছে',
  'No members yet': 'এখনো কোনো সদস্য নেই',

  // Server messages shown in toasts
  'This school is already invited': 'এই স্কুলকে ইতিমধ্যে আমন্ত্রণ জানানো হয়েছে',
  'This school is already in the group': 'এই স্কুল ইতিমধ্যে গ্রুপে আছে',
  'No active account with this email': 'এই ইমেইলে কোনো সক্রিয় অ্যাকাউন্ট নেই',
  'Already a member': 'ইতিমধ্যে সদস্য',
  'Only school staff can be group members (not students, parents or super admins)':
    'শুধু স্কুলের স্টাফ গ্রুপের সদস্য হতে পারেন (শিক্ষার্থী, অভিভাবক বা সুপার অ্যাডমিন নয়)',
  'Invitation not found': 'আমন্ত্রণ পাওয়া যায়নি',
  'Only the school itself can answer a group invitation': 'গ্রুপের আমন্ত্রণের উত্তর শুধু স্কুল নিজেই দিতে পারে',
};
