/**
 * AI fee recovery (ai-fee-recovery) — Bangla strings for AI → Fee recovery,
 * the Today card and the coaching reminder note. Spread into bn.ts.
 *
 * Terms: reminder রিমাইন্ডার, overdue বকেয়া, family পরিবার, approve অনুমোদন.
 */
export const bnFeeRecovery: Record<string, string> = {
  'Fee recovery': 'ফি আদায়',
  'Fee recovery settings': 'ফি আদায়ের সেটিংস',
  'Chase overdue fees': 'বকেয়া ফি আদায় করুন',
  'One SMS per family with overdue fees, written in your school’s language and tone. Nothing is sent until you approve it.':
    'বকেয়া ফি থাকা প্রতিটি পরিবারকে একটি করে এসএমএস, আপনার স্কুলের ভাষা ও ধরনে লেখা। আপনি অনুমোদন না করা পর্যন্ত কিছুই পাঠানো হয় না।',
  'Prepare reminders': 'রিমাইন্ডার তৈরি করুন',
  'Review reminders': 'রিমাইন্ডার দেখুন',
  '{families} families owe {amount} overdue.': '{families}টি পরিবারের {amount} বকেয়া।',
  'families owe {amount} overdue': 'পরিবারের মোট {amount} বকেয়া',
  '{n} reminders are waiting for your approval.': '{n}টি রিমাইন্ডার আপনার অনুমোদনের অপেক্ষায়।',
  'No reminders are waiting. Prepare them when you are ready.': 'কোনো রিমাইন্ডার অপেক্ষায় নেই। প্রস্তুত হলে তৈরি করুন।',
  'No reminders to review': 'দেখার মতো কোনো রিমাইন্ডার নেই',
  'Press “Prepare reminders” to draft one SMS for every family that owes overdue fees.':
    'বকেয়া ফি থাকা প্রতিটি পরিবারের জন্য একটি এসএমএস খসড়া করতে “রিমাইন্ডার তৈরি করুন” চাপুন।',
  'Reminders to review': 'যে রিমাইন্ডারগুলো দেখতে হবে',
  'Approve selected ({n})': 'বাছাইকৃতগুলো অনুমোদন ({n})',
  'Approve all': 'সব অনুমোদন করুন',
  'Approve & send': 'অনুমোদন করে পাঠান',
  'Try again': 'আবার চেষ্টা করুন',
  'Select reminder for {names}': '{names}-এর রিমাইন্ডার বাছাই করুন',
  '{n} days overdue': '{n} দিন বকেয়া',
  'Last reminded {date}': 'শেষ রিমাইন্ডার {date}',
  'Never reminded': 'আগে রিমাইন্ডার পাঠানো হয়নি',
  'Not sent yet': 'এখনো পাঠানো হয়নি',
  '{chars} characters · {n} SMS': '{chars} অক্ষর · {n}টি এসএমএস',
  'Bangla / Unicode': 'বাংলা / ইউনিকোড',
  'Recently sent or closed': 'সম্প্রতি পাঠানো বা বন্ধ করা',
  'Send {n} SMS now?': 'এখনই {n}টি এসএমএস পাঠাবেন?',
  'Each family gets one SMS. This uses about {segments} SMS credits from your school’s balance.':
    'প্রতিটি পরিবার একটি করে এসএমএস পাবে। এতে আপনার স্কুলের ব্যালান্স থেকে প্রায় {segments}টি এসএমএস ক্রেডিট খরচ হবে।',
  'Families who paid since the reminder was prepared are skipped automatically.':
    'রিমাইন্ডার তৈরির পর যারা পরিশোধ করেছেন, তাদের স্বয়ংক্রিয়ভাবে বাদ দেওয়া হবে।',
  'Send SMS': 'এসএমএস পাঠান',
  '{n} reminders prepared. {skipped} families skipped.': '{n}টি রিমাইন্ডার তৈরি হয়েছে। {skipped}টি পরিবার বাদ পড়েছে।',
  'AI was not used this time, so the built-in message was used.': 'এবার এআই ব্যবহার হয়নি, তাই নির্ধারিত বার্তাটি ব্যবহার করা হয়েছে।',
  'Could not prepare reminders. Please try again.': 'রিমাইন্ডার তৈরি করা যায়নি। আবার চেষ্টা করুন।',
  '{n} SMS sent.': '{n}টি এসএমএস পাঠানো হয়েছে।',
  '{n} could not be sent. Check SMS credits, then try again.': '{n}টি পাঠানো যায়নি। এসএমএস ক্রেডিট দেখে আবার চেষ্টা করুন।',
  '{n} could not be sent yet.': '{n}টি এখনো পাঠানো যায়নি।',
  '{n} families have paid since; their reminders were closed.': '{n}টি পরিবার এর মধ্যে পরিশোধ করেছে; তাদের রিমাইন্ডার বন্ধ করা হয়েছে।',
  'These reminders were already handled.': 'এই রিমাইন্ডারগুলো আগেই নিষ্পত্তি হয়েছে।',
  'Could not send. Please try again.': 'পাঠানো যায়নি। আবার চেষ্টা করুন।',
  'Reminder rejected.': 'রিমাইন্ডার বাতিল করা হয়েছে।',
  'Could not reject. Please try again.': 'বাতিল করা যায়নি। আবার চেষ্টা করুন।',
  'Days between reminders': 'দুই রিমাইন্ডারের মাঝে কত দিন',
  'Coaching reminders wait for this gap too. Reminders sent from the dues page count.':
    'কোচিং রিমাইন্ডারও এই বিরতি মেনে চলে। বকেয়া পাতা থেকে পাঠানো রিমাইন্ডারও গণনা হয়।',
  'Skip families owing less than (৳)': 'এর কম বকেয়া হলে বাদ দিন (৳)',
  'Prepare reminders automatically every morning': 'প্রতিদিন সকালে নিজে থেকে রিমাইন্ডার তৈরি করুন',
  'At about 9:00 the drafts are ready for you. They are never sent without your approval.':
    'সকাল প্রায় ৯টায় খসড়াগুলো তৈরি থাকবে। আপনার অনুমোদন ছাড়া কখনো পাঠানো হবে না।',
  'Settings saved.': 'সেটিংস সংরক্ষিত হয়েছে।',
  'Could not save settings.': 'সেটিংস সংরক্ষণ করা যায়নি।',
  'No family owes overdue fees.': 'কোনো পরিবারের বকেয়া ফি নেই।',
};
