/**
 * Track A (P0 security and blocker fixes) — Bangla strings. Spread at the
 * START of the main dictionary (bn.ts), so a key that already exists there wins.
 */
export const bnP0Fix: Record<string, string> = {
  // B060 pending registrations
  'Email confirmed': 'ইমেইল নিশ্চিত হয়েছে',
  'Email not confirmed': 'ইমেইল নিশ্চিত হয়নি',
  'Email not confirmed. Approve only if you know this person; your approval is recorded.':
    'ইমেইল নিশ্চিত হয়নি। এই ব্যক্তিকে চিনলে তবেই অনুমোদন করুন; আপনার অনুমোদন রেকর্ড করা হবে।',
  'This email is not yet approved to apply. Contact PeopleNIT to request access:': 'এই ইমেইল দিয়ে আবেদন করার অনুমতি এখনও দেওয়া হয়নি। অনুমতির জন্য PeopleNIT-এর সাথে যোগাযোগ করুন:',
  "with a link to set your password once it's approved.": 'অনুমোদনের পর পাসওয়ার্ড সেট করার একটি লিংক পাঠানো হবে।',
  'Institution approved': 'প্রতিষ্ঠান অনুমোদিত হয়েছে',
  'A set-password link was emailed to {email}. It works once and is valid for {hours} hours.': '{email} ঠিকানায় পাসওয়ার্ড সেট করার লিংক ইমেইল করা হয়েছে। লিংকটি একবারই কাজ করবে এবং {hours} ঘণ্টা বৈধ থাকবে।',
  'The email could not be sent. Copy the set-password link below and send it to {email} yourself. It works once and is valid for {hours} hours.': 'ইমেইল পাঠানো যায়নি। নিচের পাসওয়ার্ড সেট করার লিংকটি কপি করে নিজে {email} ঠিকানায় পাঠান। লিংকটি একবারই কাজ করবে এবং {hours} ঘণ্টা বৈধ থাকবে।',
  'Email is not switched on, so nothing was emailed. Copy the set-password link below and send it to {email} yourself. It works once and is valid for {hours} hours.': 'ইমেইল চালু নেই, তাই কিছু ইমেইল করা হয়নি। নিচের পাসওয়ার্ড সেট করার লিংকটি কপি করে নিজে {email} ঠিকানায় পাঠান। লিংকটি একবারই কাজ করবে এবং {hours} ঘণ্টা বৈধ থাকবে।',
  'Admin email': 'অ্যাডমিনের ইমেইল',
  '{n} unmarked, saved as Present': '{n} জন চিহ্নিত হয়নি, উপস্থিত হিসেবে সংরক্ষিত হবে',
  'Set-password link': 'পাসওয়ার্ড সেট করার লিংক',
  'The link could not be created. Press Resend link to try again.': 'লিংক তৈরি করা যায়নি। আবার চেষ্টা করতে "লিংক আবার পাঠান" চাপুন।',
  'Sign-in page': 'সাইন-ইন পেজ',
  'Copy link': 'লিংক কপি করুন',
  'Resend link': 'লিংক আবার পাঠান',
  'Resend set-password link': 'পাসওয়ার্ড সেট করার লিংক আবার পাঠান',
  'A new set-password link was created.': 'পাসওয়ার্ড সেট করার নতুন লিংক তৈরি হয়েছে।',
  'Could not create a new link.': 'নতুন লিংক তৈরি করা যায়নি।',
  'Open the Approved tab and use Resend set-password link.': 'অনুমোদিত ট্যাব খুলে "পাসওয়ার্ড সেট করার লিংক আবার পাঠান" ব্যবহার করুন।',
  // B062/B063 staff login
  'Login access': 'লগইন সুবিধা',
  'Auto (from the role name)': 'স্বয়ংক্রিয় (পদের নাম অনুযায়ী)',
  'Teacher login': 'শিক্ষক লগইন',
  'Accountant login': 'হিসাবরক্ষক লগইন',
  'Librarian login': 'গ্রন্থাগারিক লগইন',
  'Transport officer login': 'পরিবহন কর্মকর্তা লগইন',
  'No login (cannot sign in)': 'লগইন নেই (সাইন ইন করতে পারবেন না)',
  'Staff member created successfully': 'কর্মী সফলভাবে যোগ হয়েছে',
  'Added without a login. They cannot sign in until an admin gives them one on the Users page.':
    'লগইন ছাড়া যোগ হয়েছে। ব্যবহারকারী পেজ থেকে অ্যাডমিন লগইন না দেওয়া পর্যন্ত তিনি সাইন ইন করতে পারবেন না।',
  'Staff login created': 'কর্মীর লগইন তৈরি হয়েছে',
  'This password is shown only once. Share it with the staff member securely.':
    'এই পাসওয়ার্ড শুধু একবার দেখানো হবে। নিরাপদভাবে কর্মীকে জানান।',
  'Login role': 'লগইনের ভূমিকা',
  'Temporary password': 'অস্থায়ী পাসওয়ার্ড',
  // B066 payroll
  'Skipped (base salary not set): {names}': 'বাদ দেওয়া হয়েছে (মূল বেতন নির্ধারিত নেই): {names}',
  // B044 starter data
  'Created {c} classes and {s} sections.': '{c}টি শ্রেণি ও {s}টি শাখা তৈরি হয়েছে।',
  'Could not create the starter data.': 'প্রাথমিক তথ্য তৈরি করা যায়নি।',
  'Quick start: create starter classes': 'দ্রুত শুরু: প্রাথমিক শ্রেণিগুলো তৈরি করুন',
  'Optional. Edit the lists, then press Create. Nothing is added until you do.':
    'ঐচ্ছিক। তালিকা ঠিক করে "তৈরি করুন" চাপুন। না চাপা পর্যন্ত কিছুই যোগ হবে না।',
  'Classes (comma separated)': 'শ্রেণিসমূহ (কমা দিয়ে আলাদা করুন)',
  'Sections for each class (comma separated)': 'প্রতিটি শ্রেণির শাখা (কমা দিয়ে আলাদা করুন)',
  'Also create a session year': 'একটি সেশন বছরও তৈরি করুন',
  'Session name': 'সেশনের নাম',
  'Also create Mid Term, Half Yearly and Final Term exams': 'মধ্যবর্তী, অর্ধবার্ষিক ও বার্ষিক পরীক্ষাও তৈরি করুন',
  'Create': 'তৈরি করুন',
};
