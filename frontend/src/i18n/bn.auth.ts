// Bangla for the sign-in page and the shared auth frame (2026-12-21 redesign).
export const bnAuth: Record<string, string> = {
  // Brand panel
  'PeopleNIT SMS home': 'PeopleNIT SMS হোম',
  'Attendance, fees and results for your school, in one place': 'আপনার প্রতিষ্ঠানের হাজিরা, ফি আর ফলাফল — এক জায়গায়',
  'For schools, madrasas and coaching centres in Bangladesh, in English and Bangla.':
    'বাংলাদেশের স্কুল, মাদ্রাসা ও কোচিং সেন্টারের জন্য, বাংলা ও ইংরেজিতে।',
  'Today': 'আজ',
  'Sample school': 'নমুনা প্রতিষ্ঠান',
  'Present': 'উপস্থিত',
  'Fees collected': 'ফি আদায়',
  'Payments to approve': 'অনুমোদনের অপেক্ষায় পেমেন্ট',
  'Class 8 roll call done, absent parents told by SMS': '৮ম শ্রেণির হাজিরা শেষ, অনুপস্থিতদের অভিভাবককে SMS গেছে',

  // Sign in
  'Sign in': 'সাইন ইন',
  'Use the email or mobile number your school registered.': 'প্রতিষ্ঠানে নিবন্ধিত ইমেইল বা মোবাইল নম্বর দিন।',
  'Email or mobile number': 'ইমেইল বা মোবাইল নম্বর',
  'Password': 'পাসওয়ার্ড',
  'Forgot password?': 'পাসওয়ার্ড ভুলে গেছেন?',
  'Hide password': 'পাসওয়ার্ড লুকান',
  'Show password': 'পাসওয়ার্ড দেখুন',
  'Caps Lock is on': 'Caps Lock চালু আছে',
  'Keep me signed in on this device': 'এই ডিভাইসে সাইন ইন রাখুন',
  'School code': 'প্রতিষ্ঠানের কোড',
  'optional': 'ঐচ্ছিক',
  'EIIN or school code': 'EIIN বা প্রতিষ্ঠানের কোড',
  'Signing in to a specific school? Add the school code': 'নির্দিষ্ট প্রতিষ্ঠানে সাইন ইন করবেন? প্রতিষ্ঠানের কোড দিন',
  'Try again in {time}': '{time} পরে আবার চেষ্টা করুন',
  'Too many failed attempts. Try again in {time}.': 'অনেকবার ভুল হয়েছে। {time} পরে আবার চেষ্টা করুন।',
  'New school?': 'নতুন প্রতিষ্ঠান?',
  'Create a free account': 'বিনামূল্যে অ্যাকাউন্ট খুলুন',
  'Enter a valid email address or mobile number': 'সঠিক ইমেইল বা মোবাইল নম্বর দিন',
  'Confirm your email address before signing in. We sent a link to {email}.':
    'সাইন ইনের আগে ইমেইল নিশ্চিত করুন। {email} ঠিকানায় লিংক পাঠানো হয়েছে।',
  'Sending…': 'পাঠানো হচ্ছে…',
  'Send a new link': 'নতুন লিংক পাঠান',
  'Could not send the email. Please try again shortly.': 'ইমেইল পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।',

  // Identifier validation (utils/identifier.ts)
  'Enter your email address or mobile number.': 'ইমেইল বা মোবাইল নম্বর দিন।',
  'Please enter a valid email address.': 'সঠিক ইমেইল ঠিকানা দিন।',
  'Mobile number must have at least 11 digits (e.g., 01700000000).': 'মোবাইল নম্বরে অন্তত ১১টি অঙ্ক লাগবে (যেমন 01700000000)।',
  'Mobile number cannot exceed 13 digits.': 'মোবাইল নম্বর ১৩ অঙ্কের বেশি হতে পারবে না।',
  'Mobile number is required.': 'মোবাইল নম্বর দিতে হবে।',

  // Two-step verification
  'Two-step verification': 'দুই ধাপের যাচাই',
  'Enter one of the 8-character backup codes you saved when you turned this on.':
    'চালু করার সময় সংরক্ষণ করা ৮ অক্ষরের একটি ব্যাকআপ কোড দিন।',
  'Open your authenticator app and enter the 6-digit code it shows.': 'অথেনটিকেটর অ্যাপ খুলে সেখানে দেখানো ৬ অঙ্কের কোড দিন।',
  'We sent a 6-digit code to {to}.': '{to} ঠিকানায় ৬ অঙ্কের কোড পাঠানো হয়েছে।',
  'your email address': 'আপনার ইমেইল',
  'Backup code': 'ব্যাকআপ কোড',
  'Verification code': 'যাচাই কোড',
  'Use my verification code instead': 'যাচাই কোড ব্যবহার করব',
  'Lost your device? Use a backup code': 'ডিভাইস হারিয়েছেন? ব্যাকআপ কোড ব্যবহার করুন',
  'Verify and sign in': 'যাচাই করে সাইন ইন',
  'Use a different account': 'অন্য অ্যাকাউন্ট ব্যবহার করুন',

  // Forgot password
  'Something went wrong. Please try again shortly.': 'কিছু একটা সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।',
  'Check your email': 'ইমেইল দেখুন',
  'If an account matches those details, we have sent a link to reset your password. It expires in one hour.':
    'এই তথ্যের সাথে কোনো অ্যাকাউন্ট মিললে পাসওয়ার্ড বদলের লিংক পাঠানো হয়েছে। লিংকটি এক ঘণ্টা কাজ করবে।',
  'Got it': 'ঠিক আছে',
  'Reset your password': 'পাসওয়ার্ড বদলান',
  'Enter the email address or mobile number on your account and we will send you a link to choose a new password.':
    'অ্যাকাউন্টের ইমেইল বা মোবাইল নম্বর দিন, নতুন পাসওয়ার্ড বেছে নেওয়ার লিংক পাঠানো হবে।',
  'Send reset link': 'লিংক পাঠান',
};
