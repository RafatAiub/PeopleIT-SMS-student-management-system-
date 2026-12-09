/**
 * T16 file uploads - Bangla strings. Spread at the START of the main
 * dictionary (bn.ts), so a key that already exists there wins.
 */
export const bnFiles: Record<string, string> = {
  // Validation errors
  'File is larger than 25 MB': 'ফাইলটি ২৫ এমবির বেশি',
  "This file type isn't allowed": 'এই ধরনের ফাইল অনুমোদিত নয়',
  'This file is empty': 'ফাইলটি খালি',
  'Upload failed. Check your connection and try again.': 'আপলোড হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
  'Upload cancelled': 'আপলোড বাতিল করা হয়েছে',
  'Storage limit reached': 'স্টোরেজের সীমা পূর্ণ হয়েছে',
  // Upload box
  'Drag a file here, or tap to choose': 'ফাইল এখানে টেনে আনুন, অথবা বেছে নিতে ট্যাপ করুন',
  'Choose a file to upload': 'আপলোডের জন্য ফাইল বেছে নিন',
  'Up to {size}': 'সর্বোচ্চ {size}',
  'Uploading': 'আপলোড হচ্ছে',
  'Cancel upload': 'আপলোড বাতিল করুন',
  'Retry': 'আবার চেষ্টা করুন',
  'Remove': 'সরান',
  'Remove file': 'ফাইল সরান',
  'Replace file': 'ফাইল বদলান',
  'Current file': 'বর্তমান ফাইল',
  'Open file': 'ফাইল খুলুন',
  'Could not open this file.': 'ফাইলটি খোলা যায়নি।',
  'Upload a file': 'ফাইল আপলোড করুন',
  'Or paste a link': 'অথবা লিংক পেস্ট করুন',
  'Link': 'লিংক',
  'Attachment': 'সংযুক্তি',
  'Attachment (receipt / bill)': 'সংযুক্তি (রসিদ / বিল)',
  'Link must start with http:// or https://': 'লিংক http:// বা https:// দিয়ে শুরু হতে হবে',
  'Paste a link to Google Drive, YouTube, OneDrive, or any hosted file (must start with https://).':
    'গুগল ড্রাইভ, ইউটিউব, ওয়ানড্রাইভ বা যেকোনো অনলাইন ফাইলের লিংক দিন (https:// দিয়ে শুরু হতে হবে)।',
  // Logo / media
  'Logo preview': 'লোগোর প্রিভিউ',
  'Institute logo': 'প্রতিষ্ঠানের লোগো',
  'PNG, JPG or WebP, up to 25 MB': 'PNG, JPG বা WebP, সর্বোচ্চ ২৫ এমবি',
  'JPG, PNG, WebP, MP4, PDF and more — up to 25 MB': 'JPG, PNG, WebP, MP4, PDF ও আরও — সর্বোচ্চ ২৫ এমবি',
  // Plan & usage
  'File storage': 'ফাইল স্টোরেজ',
  '{used} of {limit}': '{limit}-এর মধ্যে {used}',
  'Storage limit reached. New uploads are blocked until you free space or upgrade.':
    'স্টোরেজের সীমা পূর্ণ। জায়গা খালি করা বা আপগ্রেড না করা পর্যন্ত নতুন আপলোড বন্ধ থাকবে।',
};
