# PeopleNIT SMS on Google Play

The Android app is a **Trusted Web Activity** (TWA). It opens `https://school.takesolutiontoday.com/` full-screen in Chrome's engine, with no browser bar. Every feature of the website is in the app, and a website deploy updates the app's screens. A new Play release is needed only to change the app's name, icon, colours, address or Android version.

- Package: `com.peoplenit.sms` · Name: **PeopleNIT SMS** (home screen: **PeopleNIT**) · Android 7.0+ (API 24), target API 36
- Push notifications: Web Push through the app (notification permission is asked from the "Turn on" button)
- Project: [android/](../../android) (made by Bubblewrap from [android/twa-manifest.json](../../android/twa-manifest.json))

## Files ready to upload (on the owner's PC, not in git)

`%USERPROFILE%\peoplenit-keys\`
| File | What it is |
|---|---|
| `build\peoplenit-sms-1.0.0.aab` | **Upload this to Play Console** (App bundle). |
| `build\peoplenit-sms-1.0.0.apk` | Install directly on a phone to try it (send it over WhatsApp/USB, allow "install unknown apps"). |
| `peoplenit-upload.jks` + `PASSWORDS.txt` | The **upload key** and its password. **Back up both now** (USB drive + a password manager). Without them you cannot publish updates; Google can reset a lost upload key, but it takes days. |

Upload key SHA-256 (public, already in `frontend/public/.well-known/assetlinks.json`):
`C4:C3:20:94:EB:14:CD:50:18:2E:E2:8C:B3:EB:94:78:CD:66:69:4F:92:FE:48:D4:D8:BA:2B:F0:11:91:53:65`

## Before the first upload

1. **Deploy the website** with this release. The app needs these live on `school.takesolutiontoday.com`:
   - `/.well-known/assetlinks.json` (proves the app and the site belong together; without it the app shows a browser bar)
   - the new icons and `/delete-account`
   - push needs `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` set on Render production (generate with `npx web-push generate-vapid-keys`; never reuse local test keys).
   Check: open `https://school.takesolutiontoday.com/.well-known/assetlinks.json` in a browser and you see the JSON.
2. **Fill the legal placeholders** (`[Company legal name]`, `[Support email]`, …) in `frontend/src/pages/legal/legalContent.en.ts` and `.bn.ts`. Play shows your privacy policy and deletion page to users.

## Play Console steps (owner)

1. Create a developer account at **play.google.com/console** ($25 once). Choose **Organization** if you have a trade licence (needs a D-U-N-S number); **Personal** accounts must run a closed test with 12 testers for 14 days before going public.
2. **Create app** → name "PeopleNIT SMS", default language English, App, Free.
3. **App integrity → App signing:** keep "Google manages and protects your app signing key". After the first upload, copy the **App signing key certificate SHA-256** and add it to `frontend/public/.well-known/assetlinks.json` as a second entry in `sha256_cert_fingerprints`, then deploy the website. (Phones that install from Play get Google's signature, so this is required for the full-screen app.)
4. **Testing → Internal testing → Create release** → upload `peoplenit-sms-1.0.0.aab` → add your own email as tester → install from the link and check.
5. Fill **App content** (answers below), the **Store listing** (text below), then **Production → Create release** with the same bundle.

### App content answers
| Question | Answer |
|---|---|
| Privacy policy | `https://school.takesolutiontoday.com/privacy` |
| App access | Restricted: give a demo school login (admin + parent) for reviewers |
| Ads | No ads |
| Content rating | Education / reference; no violence, no user-to-user content beyond school messaging |
| Target audience | 18+ (accounts are made by schools; children use it through their school). If you pick under-13, Families policy rules apply. |
| News app | No |
| Data safety: collected | Name, email, phone, photos, student records, payment info entered by the school (TrxIDs, amounts), app activity. Not sold. Not shared with third parties except service providers (hosting, SMS, email). |
| Data safety: security | Encrypted in transit (HTTPS). Users can ask for deletion. |
| Account deletion URL | `https://school.takesolutiontoday.com/delete-account` |
| Government app / financial features | No |

### Store listing
- **Short description (EN, ≤ 80):** School & madrasa management: attendance, fees, results, notices, parent app.
- **Short description (BN):** স্কুল ও মাদ্রাসা ব্যবস্থাপনা: হাজিরা, ফি, ফলাফল, নোটিশ ও অভিভাবক অ্যাপ।
- **Full description (EN):**
  PeopleNIT SMS runs your school, madrasa or coaching centre from one app, in English and Bangla.
  • Parents: see attendance, fees due, results and notices; pay by bKash/Nagad and send the TrxID; get free alerts on the phone.
  • Teachers: take attendance in seconds (works offline), enter marks, message parents.
  • Office: admissions, fee invoices and receipts, dues reports, SMS, ID and admit cards, Hifz tracking, accounts.
  Sign in with the login your school gave you. New schools can start free at school.takesolutiontoday.com.
- **Full description (BN):**
  PeopleNIT SMS দিয়ে আপনার স্কুল, মাদ্রাসা বা কোচিং সেন্টার এক অ্যাপেই চালান, বাংলা ও ইংরেজিতে।
  • অভিভাবক: হাজিরা, বকেয়া ফি, ফলাফল ও নোটিশ দেখুন; বিকাশ/নগদে পরিশোধ করে TrxID পাঠান; ফোনে বিনামূল্যে নোটিফিকেশন পান।
  • শিক্ষক: কয়েক সেকেন্ডে হাজিরা নিন (অফলাইনেও), নম্বর দিন, অভিভাবককে মেসেজ করুন।
  • অফিস: ভর্তি, ফি ইনভয়েস ও রসিদ, বকেয়া রিপোর্ট, এসএমএস, আইডি ও প্রবেশপত্র, হিফজ ট্র্যাকিং, হিসাব।
  স্কুলের দেওয়া লগইন দিয়ে প্রবেশ করুন। নতুন স্কুল school.takesolutiontoday.com থেকে বিনামূল্যে শুরু করতে পারে।
- **App icon:** `android/store_icon.png` (512×512).
- **Feature graphic (1024×500):** ink `#0a0a0a` background, white logo + "PeopleNIT SMS", a phone screenshot.
- **Phone screenshots (at least 2, 1080×1920):** sign-in, dashboard, attendance, fees/pay with bKash, parent portal, results. Take them in the app on a phone, or Chrome DevTools at 412×915 and scale up.
- **Category:** Education. Contact email: your support email.

## After the app is live on Play

Paste the listing URL (`https://play.google.com/store/apps/details?id=com.peoplenit.sms`) into `PLAY_STORE_URL` in [frontend/src/lib/appLinks.ts](../../frontend/src/lib/appLinks.ts) and deploy the frontend. The front page then shows "Get the Android app on Google Play" in its closing panel.

## Shipping an update

Most changes need **no** app update; deploy the website. For a new app version (new icon, name, colour, Android target):
1. In `android/twa-manifest.json` raise `appVersionCode` by 1 and set `appVersion` (e.g. `1.0.1`).
2. `node scripts/android-generate.cjs` (regenerates `android/` from the manifest; pass `http://127.0.0.1:4179` and serve `frontend/public` if the icons are not live yet).
3. Build and sign (PowerShell, from `android/`):
   ```
   $B="$env:USERPROFILE\.bubblewrap"; $env:JAVA_HOME="$B\jdk-17.0.21.1+2"; $env:ANDROID_HOME="$B\android_sdk"
   .\gradlew.bat bundleRelease assembleRelease
   jarsigner -keystore $env:USERPROFILE\peoplenit-keys\peoplenit-upload.jks -sigalg SHA256withRSA -digestalg SHA-256 app\build\outputs\bundle\release\app-release.aab upload
   ```
   (the APK needs `zipalign -p 4` then `apksigner sign` from `build-tools\36.1.0`).
4. Upload the `.aab` as a new release.

Tools live outside the repo in `%USERPROFILE%\.bubblewrap\` (JDK 17, Android SDK with build-tools 36.1.0 and platform 36, Bubblewrap 1.28 in `cli\`, `config.json`).

## iPhone (later)

iOS has no TWA. Options: add the site to the home screen (works today; push works on iOS 16.4+ from the home-screen app), or a Capacitor/WKWebView wrapper later ($99/year Apple developer account).
