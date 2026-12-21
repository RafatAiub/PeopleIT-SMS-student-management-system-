# Web push + Android app

Free phone and browser alerts, and the Play Store app. Design: [superpowers/specs/2026-12-21-android-app-and-always-on-design.md](../superpowers/specs/2026-12-21-android-app-and-always-on-design.md). Play Store steps: [android/PLAY_STORE.md](../android/PLAY_STORE.md). Keeping production awake: [deploy/ALWAYS_ON.md](../deploy/ALWAYS_ON.md).

- **Module switch:** `push_notifications` (optional, on by default). Also a plan feature key.
- **Permission:** none. Turning push on is a personal device setting, like notification preferences: every signed-in user manages only their own devices.
- **Env:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (default `mailto:support@takesolutiontoday.com`). Without the keys push is off and the server still starts. Generate with `npx web-push generate-vapid-keys`; production gets its own pair.

## What people see
- After sign-in, a card under the header: "Get alerts on this phone: absence, fees, results and notices. Free, no SMS needed." with **Turn on** / **Not now**. "Not now" hides it for 14 days. The browser permission prompt only appears after **Turn on**.
- **Settings → Notifications:** "Push notifications on this device" switch, and a **Push** column in the per-event grid (mute push for one event and keep the rest).
- Not offered: during a support session, to a super admin without a school, on browsers without push (shows "Not supported on this device"), or when the browser has blocked notifications (explains how to allow).
- Signing out removes push from that device (waits at most 2 s, never blocks sign-out).
- Tapping a notification opens the notification's link in the app (same site only), else the dashboard.

## Which events push
Push follows the in-app notification for: `ABSENCE_ALERT`, `FEE_REMINDER`, `PAYMENT_RECEIVED` (also TrxID approved), `FEE_TRX_REJECTED`, `RESULTS_PUBLISHED`, `EVENT_PUBLISHED`, `MESSAGE_RECEIVED`, `APPOINTMENT_CONFIRMED`, `APPOINTMENT_REMINDER`, `LEAVE_APPROVED`, `LEAVE_REJECTED`. It also follows when a caller passes its own channel list (attendance alerts, results, appointments) as long as IN_APP is in it (`withPush()`). Text = the in-app template (a school's in-app override applies to push too); body cut to 240 characters. Absence and TrxID-rejected are sent with high urgency.

## How it works
- `PushSubscription` (institutionId, userId, endpoint unique, p256dh, auth, userAgent, lastUsedAt). One row per device. Posting an endpoint that already exists moves it to the caller (shared family phone).
- `notify()` looks up, in one query, which recipients are active users with a device (`usersWithPush`), and queues a PUSH job only for them, so a school-wide event does not create a job per parent.
- The worker runs `push.channel.ts`: module off → SKIPPED; no device → SKIPPED; sends one push per device; a 404/410 deletes that device; any device delivered → SENT; every device gone → SKIPPED; other errors → retried by the queue.
- Browser: `public/push-sw.js`, loaded by the Workbox service worker (`importScripts`), so caching and offline attendance are unchanged.

## API
| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/push/public-key` | `{ enabled, publicKey }`; signed in |
| POST | `/api/v1/push/subscribe` | `{ endpoint (https), keys: { p256dh, auth } }` → 204; module gate |
| DELETE | `/api/v1/push/subscribe` | `{ endpoint }` → 204; removes only the caller's own row |

## Android app
Trusted Web Activity `com.peoplenit.sms` opening `https://school.takesolutiontoday.com/`, Android 7.0+ (API 24), target 36. Project in `android/` (Bubblewrap 1.28, regenerate with `node scripts/android-generate.cjs`). Digital Asset Links: `frontend/public/.well-known/assetlinks.json` (upload key now; add the Play App Signing key after the first upload). Public account-deletion page: `/delete-account` (EN + BN). Icons from `scripts/make-icons.cjs`.

## Tests
- `backend/tests/push-subscriptions.test.ts`: one row per endpoint, two devices, endpoint moves between schools, delete own only, validation, sign-in, module off, public key.
- `backend/tests/push-channel.test.ts`: adapter (per-device send, 404/410 cleanup, all gone, retry on 5xx, no device, module off, trimming, link), IN_APP template reuse, default channels, `withPush`.
- `backend/tests/push-notify.test.ts`: only subscribed active users get a PUSH job; inactive/suspended/trashed users none; none when VAPID unset.
- `frontend/src/pwa/__tests__/push.test.ts` (self-running via esbuild): opt-in rules, VAPID key decoding, support detection.
