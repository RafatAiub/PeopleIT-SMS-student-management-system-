/**
 * Class discussions (track class-discussions) — Bangla strings. Spread near
 * the start of the main dictionary (bn.ts), so a key that already exists
 * there wins.
 *
 * Terms: post পোস্ট, comment মন্তব্য, pin পিন, section সেকশন,
 * hide লুকান, report রিপোর্ট / জানান.
 */
export const bnClassDiscussions: Record<string, string> = {
  // Navigation + page
  'Class discussions': 'ক্লাস আলোচনা',
  'My class': 'আমার ক্লাস',
  'Posts and files from your class teachers': 'ক্লাস শিক্ষকদের পোস্ট ও ফাইল',
  'Posts from your class teachers. Comments show your name with a "Student account" label.':
    'আপনার ক্লাস শিক্ষকদের পোস্ট। মন্তব্যে আপনার নামের পাশে "শিক্ষার্থী অ্যাকাউন্ট" লেখা থাকে।',
  'Post notes, homework and reminders to a class or one section. Students and parents read and comment.':
    'পুরো ক্লাস বা একটি সেকশনে নোট, বাড়ির কাজ ও রিমাইন্ডার পোস্ট করুন। শিক্ষার্থী ও অভিভাবকরা পড়বেন ও মন্তব্য করবেন।',
  'No class yet': 'এখনো কোনো ক্লাস নেই',
  'Your class feed appears once the school places you in a class.': 'স্কুল আপনাকে কোনো ক্লাসে যুক্ত করলে এখানে ক্লাসের ফিড দেখা যাবে।',
  'No classes to show': 'দেখানোর মতো কোনো ক্লাস নেই',
  'You can post in classes where you are the class teacher or have periods in the timetable.':
    'যে ক্লাসের আপনি ক্লাস শিক্ষক বা রুটিনে যে ক্লাসে আপনার পিরিয়ড আছে, সেখানে পোস্ট করতে পারবেন।',
  'Class': 'ক্লাস',
  'Show': 'দেখান',
  'All posts': 'সব পোস্ট',
  'Whole class + section {name}': 'পুরো ক্লাস + সেকশন {name}',
  'No posts yet': 'এখনো কোনো পোস্ট নেই',
  'Write the first post above. Students in the class get a notification.': 'ওপরে প্রথম পোস্টটি লিখুন। ক্লাসের শিক্ষার্থীরা নোটিফিকেশন পাবে।',
  'Posts from your teachers will show here.': 'শিক্ষকদের পোস্ট এখানে দেখা যাবে।',
  'Show older posts': 'আগের পোস্ট দেখুন',

  // Composer
  'Post to {name}': '{name}-এ পোস্ট করুন',
  'Homework, a reminder, a note for the class…': 'বাড়ির কাজ, রিমাইন্ডার বা ক্লাসের জন্য কোনো নোট…',
  'At most {n} characters': 'সর্বোচ্চ {n} অক্ষর',
  'Who sees it': 'কারা দেখবে',
  'Whole class': 'পুরো ক্লাস',
  'Section {name} only': 'শুধু সেকশন {name}',
  'Turn comments off': 'মন্তব্য বন্ধ করুন',
  'Turn comments on': 'মন্তব্য চালু করুন',
  'Attach': 'ফাইল যুক্ত করুন',
  'Post': 'পোস্ট করুন',
  'Remove {name}': '{name} সরান',
  'Up to {n} files per post.': 'প্রতি পোস্টে সর্বোচ্চ {n}টি ফাইল।',
  'Upload failed.': 'আপলোড হয়নি।',
  'Posted. The class has been told.': 'পোস্ট হয়েছে। ক্লাসকে জানানো হয়েছে।',
  'Could not post. Try again.': 'পোস্ট করা যায়নি। আবার চেষ্টা করুন।',

  // Post card
  'Student account': 'শিক্ষার্থী অ্যাকাউন্ট',
  'Parent': 'অভিভাবক',
  'Teacher': 'শিক্ষক',
  'Admin': 'অ্যাডমিন',
  'edited': 'সম্পাদিত',
  'Pinned': 'পিন করা',
  'Section {name}': 'সেকশন {name}',
  'Comments off': 'মন্তব্য বন্ধ',
  'Post options': 'পোস্টের অপশন',
  'Pin to top': 'ওপরে পিন করুন',
  'Unpin': 'পিন সরান',
  'Edit': 'সম্পাদনা',
  'Edit post': 'পোস্ট সম্পাদনা',
  'Delete post': 'পোস্ট মুছুন',
  'Delete this post and its comments?': 'এই পোস্ট ও এর মন্তব্যগুলো মুছবেন?',
  'Post deleted': 'পোস্ট মুছে ফেলা হয়েছে',
  'Could not delete the post.': 'পোস্ট মোছা যায়নি।',
  'Could not change the post.': 'পোস্ট পরিবর্তন করা যায়নি।',
  'Could not save the post.': 'পোস্ট সংরক্ষণ করা যায়নি।',
  'Could not open the file.': 'ফাইল খোলা যায়নি।',
  'Comments are turned off for this post.': 'এই পোস্টে মন্তব্য বন্ধ আছে।',
  'Write a comment…': 'মন্তব্য লিখুন…',
  'Comment': 'মন্তব্য',
  'Could not add the comment.': 'মন্তব্য যোগ করা যায়নি।',
  'Hidden from students': 'শিক্ষার্থীদের কাছ থেকে লুকানো',
  'Reported': 'রিপোর্ট করা হয়েছে',
  'Show to students': 'শিক্ষার্থীদের দেখান',
  'Hide from students': 'শিক্ষার্থীদের কাছ থেকে লুকান',
  'Could not change the comment.': 'মন্তব্য পরিবর্তন করা যায়নি।',
  'Report to the teacher': 'শিক্ষককে জানান',
  'Reported to the teacher': 'শিক্ষককে জানানো হয়েছে',
  'Could not report the comment.': 'মন্তব্যটি জানানো যায়নি।',
  'Delete comment': 'মন্তব্য মুছুন',
  'Delete this comment?': 'এই মন্তব্য মুছবেন?',
  'Could not delete the comment.': 'মন্তব্য মোছা যায়নি।',

  // Notification settings
  'Class discussion post': 'ক্লাস আলোচনায় নতুন পোস্ট',
};
