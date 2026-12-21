# Android app + always-on production — design (2026-12-21)

## Intent
The owner wants PeopleNIT SMS on Google Play so schools trust it ("we're on Play Store") and so parents get free push notifications instead of paid SMS. Production must stay fast (no sleeping server) and must not lose data. Everything already built must keep working.

Owner decisions (approved 2026-12-21, from the earlier recommendation):
- One Android app, "PeopleNIT SMS", black and red, the same app as the website, so new features reach it automatically.
- One app for everyone: parents, teachers, admins sign in with their usual login.
- Push notifications: absent today, fee due, payment approved, results published, notices.
- Phone extras: camera upload, stay signed in.
- iPhone later. Google Play developer account: owner sets it up later; we build everything up to the upload.
- Render must be always on.

## Goals
1. A signed Android App Bundle (.aab) ready to upload to Play Console.
2. Web Push that works in the Android app and in Chrome/Edge on any phone or PC.
3. Production always on, with a tested way to get data back.
4. A regression check that the existing features still work after this release.

## Non-goals
- A separate native app or a rewrite in React Native/Flutter.
- iOS app.
- Firebase/FCM (not needed; see approaches).
- Replacing SMS. Push is added next to SMS; schools keep SMS for parents without the app.

## Anti-goals (failure even if it "works")
- Any risk to production data, or migrations that are not additive.
- The website getting slower (heavier bundle, blocking service worker, extra round trips on page load).
- A Play Store listing rejected as "just a website" because it has no app-like features.
- Signing keys committed to the public repo or lost (a lost upload key blocks updates).

## Approaches considered (owner handed the "how" to engineering)
| Approach | Trade-off | Pick |
|---|---|---|
| **Trusted Web Activity (Bubblewrap) + Web Push (VAPID)** | Runs the live site full-screen in Chrome; same login, camera input, storage. Push uses standard Web Push: free, no Firebase account. Updates ship with every web deploy. Needs `/.well-known/assetlinks.json` on the domain. | **Chosen** |
| Capacitor shell + Firebase Cloud Messaging | Native plugins (camera, FCM), but needs a Firebase project, a second push system, and native rebuilds for plugin changes. More moving parts for the same result today. | Later, only if a native feature is needed |
| Native app (React Native / Flutter) | Months of work; duplicates every screen. | Rejected |

Always-on options:
| Option | Trade-off | Pick |
|---|---|---|
| **Render Starter plan (~$7/month)** | Never sleeps, background jobs run on time, zero-downtime deploys. Needs the owner's card. | **Recommended** |
| Free plan + keep-alive ping every 10 min | Free, but uses all 750 free hours, pings can be late, restarts still happen. Stopgap only. | Fallback if the owner says no |

## Design
### A. Web Push (backend + frontend, behind module switch `push_notifications`, default on)
- New model `PushSubscription` (institutionId, userId, endpoint unique, p256dh, auth, userAgent, createdAt, lastUsedAt). One additive migration.
- New `NotificationChannel` value `PUSH` (additive enum value).
- Routes `/api/v1/push`: `GET /public-key`, `POST /subscribe`, `DELETE /subscribe`. Any signed-in role; scoped by institutionId + userId.
- Sending: the notifications service adds a PUSH delivery for in-app notifications whose user has a subscription. Sent via the `web-push` library on the existing BullMQ queue, so page requests are never slowed. 404/410 from the push service deletes the subscription.
- Env: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Push is off when they are missing (server still starts).
- Frontend: the existing Workbox service worker loads one small `push-sw.js` via `importScripts` (handles `push` + `notificationclick`, opens the notification's link). Today's caching and offline rules are not touched (changed from an `injectManifest` rewrite: less risk to offline attendance). A "Turn on notifications" prompt appears after sign-in (never on page load), in English and Bangla; also a toggle in the profile/notification settings.
- Events covered first: absent today, fee due/overdue reminder, TrxID payment approved/rejected, results published, new notice. They already create in-app notifications, so they get push automatically.

### B. Android app (TWA)
- `android/` folder made with Bubblewrap: package `com.peoplenit.sms`, start URL `https://school.takesolutiontoday.com/`, ink theme, red accent, notification delegation on.
- PNG icons (192, 512, maskable 512) and a splash, generated from `favicon.svg`; also added to the web manifest.
- `frontend/public/.well-known/assetlinks.json` with the upload-key SHA-256. The Play App Signing fingerprint is added after the owner creates the Play account (a one-line change).
- Upload keystore is created **outside the repo**; `.gitignore` blocks `*.keystore`/`*.jks`. The owner gets told where it is and must back it up.
- Output: `app-release-bundle.aab` + a short `docs/android/PLAY_STORE.md` (listing text EN/BN, screenshots list, privacy policy URL, data-safety answers, steps for the owner).

### C. Production safety
- Always-on (**owner decision 2026-12-21: stay on the free plan**): an outside uptime monitor calls `GET /health` every 5 minutes, so the server never reaches the 15-minute sleep, and it emails the owner when production is down. A GitHub Actions cron is not enough on its own (its runs are often 10–30 minutes late). `/health` must stay cheap (no heavy DB work) so the pings never slow the site.
- **Free-hours limit:** Render free gives 750 instance-hours per workspace per month; prod awake 24/7 uses ~744. The test service `peoplenit-sms` must not share those hours (suspend it when not testing, or keep it in another workspace), or Render stops every free service near month end.
- App address (**owner decision 2026-12-21**): `https://school.takesolutiontoday.com`.
- Check that Render and Neon are in the same region; a cross-region pair adds delay to every query. Report before moving anything (a move is a separate, owner-approved job).
- Backups: confirm Neon's restore window; add a documented restore drill. No data leaves the owner's accounts.
- Release: additive migration only; `prisma migrate deploy` runs on start as today.

### D. Regression check
- Before release: tsc both workspaces, vite build, the new push tests, and the existing tests for notifications, attendance alerts, P1b and results.
- After release: a read-only browser walk through production (sign in, dashboard, students, fees, attendance, results, notices, parent portal) plus one push sent to a test device.

## Left to the builder
File layout inside modules, the exact prompt wording, icon generation tool, and the queue job name.
