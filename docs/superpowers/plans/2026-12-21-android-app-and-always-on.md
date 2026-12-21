# Android app (TWA) + Web Push + always-on Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Play-Store-ready Android app that is the live web app, add free Web Push for parents/staff, and keep the free Render server awake without risking data or speed.

**Architecture:** Web Push is a new notification channel `PUSH` that plugs into the existing `notify()` → BullMQ → channel-adapter pipeline, using standard VAPID Web Push (`web-push` npm). The browser side is one small `push-sw.js` loaded by the existing Workbox service worker via `importScripts`, so today's caching/offline rules are untouched. The Android app is a Trusted Web Activity built with Bubblewrap that opens `https://school.takesolutiontoday.com/`; Chrome inside the TWA handles login storage, camera inputs and push.

**Tech Stack:** Express + Prisma 5 + BullMQ (backend), React + Vite + vite-plugin-pwa (generateSW) (frontend), `web-push`, `@bubblewrap/cli`, JDK 17 + Android SDK (downloaded by Bubblewrap).

**Spec:** [docs/superpowers/specs/2026-12-21-android-app-and-always-on-design.md](../specs/2026-12-21-android-app-and-always-on-design.md)

## Global Constraints
- Work in worktree `../sms-push` on branch `feat/android-app` with a real `npm install`; test DB `sms_test_push`. Never junction `node_modules`.
- Never touch `backend/.env`; never run anything against production data. Merge with `/verify`. Never `git push`.
- Migration: one additive migration, timestamp later than `20261221150000_coaching_mode` (use `20261221170000_web_push`), made with `prisma migrate diff`; empty-DB replay + drift check must exit 0.
- Every query scoped by `institutionId`.
- All UI text in English and Bangla (`frontend/src/i18n/bn.ts`). Brand: ink `#0a0a0a`, red `#e5241d` only for the single main CTA; `node scripts/check-brand.cjs` prints "clean".
- Module switch key `push_notifications`, group `optional`, `defaultEnabled: true`. No T6 permission key: subscribing is a personal device setting like notification preferences (any signed-in role, own user only).
- App address: `https://school.takesolutiontoday.com`. Android package id: `com.peoplenit.sms`. App name "PeopleNIT SMS", short name "PeopleNIT".
- Push is off (server still starts, deliveries SKIPPED) when `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` are unset.
- Signing keystore lives outside the repo at `%USERPROFILE%\peoplenit-keys\peoplenit-upload.jks`; `*.jks` and `*.keystore` in `.gitignore`.
- Website must not get slower: no new code on the first-load path except a lazy import; no prompt on page load.

## Review Focus
1. A user signs in on two phones and a PC → each device gets its own subscription; one push per device; signing out on one device removes only that device's subscription.
2. A phone uninstalls the app / clears Chrome → the push service returns 404/410 → that subscription is deleted, other devices still receive, delivery is SENT if any device received.
3. A school turns the `push_notifications` module off → no push leaves for that school (SKIPPED), in-app/SMS unchanged.
4. A user from school A posts a subscription endpoint already stored for a user of school B (shared family phone) → the row moves to the new user/school; school B's user no longer gets pushes on that device.
5. Browser without Push support (iPhone Safari outside home screen, old Android WebView) → no prompt, no errors, settings toggle shows "Not supported on this device".

---

### Task 1: PushSubscription model, PUSH channel, subscribe API

**Files:**
- Modify: `backend/prisma/schema.prisma` (enum `NotificationChannel` add `PUSH`; new model `PushSubscription`)
- Create: `backend/prisma/migrations/20261221170000_web_push/migration.sql`
- Create: `backend/src/modules/push/push.routes.ts`, `push.controller.ts`, `push.service.ts`, `push.dto.ts`
- Modify: `backend/src/app.ts` (mount `/api/v1/push`), `backend/src/config/env.ts` (`VAPID_PUBLIC_KEY?`, `VAPID_PRIVATE_KEY?`, `VAPID_SUBJECT` default `mailto:support@takesolutiontoday.com`), `backend/src/modules/institution/modules.registry.ts` (entry `push_notifications`, label "Push notifications" / "পুশ নোটিফিকেশন")
- Test: `backend/tests/push-subscriptions.test.ts`

**Interfaces:**
- Produces: model `PushSubscription { id, institutionId, userId, endpoint String @unique, p256dh, auth, userAgent String?, createdAt, lastUsedAt DateTime? }`, `@@index([institutionId, userId])`, relations to Institution and User with `onDelete: Cascade`.
- Produces: `pushService.upsertSubscription(institutionId: string, userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent?: string): Promise<void>`; `pushService.removeSubscription(institutionId: string, userId: string, endpoint: string): Promise<void>`; `pushService.listForUser(institutionId: string, userId: string): Promise<PushSubscription[]>`; `pushService.deleteByEndpoint(endpoint: string): Promise<void>`; `pushService.isPushConfigured(): boolean`.
- Routes (all `authenticate, setTenant, requireTenant, requireModule('push_notifications')` except public-key): `GET /api/v1/push/public-key` → `{ enabled: boolean, publicKey: string | null }`; `POST /api/v1/push/subscribe` body `{ endpoint (https URL, ≤ 2048), keys: { p256dh, auth } }` → 204; `DELETE /api/v1/push/subscribe` body `{ endpoint }` → 204.

- [ ] **Step 1: Write failing tests** in `push-subscriptions.test.ts`: `subscribe stores one row per endpoint` (POST twice same endpoint → 1 row); `same user two devices → 2 rows`; `endpoint re-used by another school's user moves to the new owner` (Review Focus 4); `DELETE removes only own row` (user B deleting user A's endpoint → row stays); `module off → 403/404 per requireModule convention`; `public-key returns enabled:false when VAPID unset`; `rejects non-https endpoint with 400`.
- [ ] **Step 2: Run** `cd backend && set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_push&& npx jest --runInBand tests/push-subscriptions.test.ts` → FAIL (route 404 / model missing).
- [ ] **Step 3: Schema + migration.** Edit schema, then `npx prisma migrate diff --from-schema-datamodel <copy of old schema> --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/20261221170000_web_push/migration.sql`. Expected SQL: `ALTER TYPE "NotificationChannel" ADD VALUE 'PUSH';` + `CREATE TABLE "push_subscriptions"`/`"PushSubscription"` (follow the schema's `@@map` convention) + unique index + FKs. Nothing else. Stop the backend before `npx prisma generate`.
- [ ] **Step 4: Implement** service, DTO (zod), controller, routes, env, module registry entry. `upsertSubscription` uses `prisma.pushSubscription.upsert({ where: { endpoint } ... })` setting institutionId/userId/keys on update (this is the Review Focus 4 behaviour).
- [ ] **Step 5: Run** the test file → PASS. Also `tests/module-switches.test.ts` → PASS. `npx tsc --noEmit` in backend → 0 errors.
- [ ] **Step 6: Replay** all migrations on an empty DB and run the drift check → exit 0.
- [ ] **Step 7: Commit** `feat(push): PushSubscription model, PUSH channel, subscribe API`.

### Task 2: Push channel adapter and which events push

**Files:**
- Create: `backend/src/modules/notifications/channels/push.channel.ts`
- Modify: `channels/index.ts` (register `PUSH`), `renderer.ts` (PUSH uses IN_APP template), `notifications.service.ts` (`DEFAULT_CHANNELS`), `backend/package.json` (`web-push` + `@types/web-push`)
- Test: `backend/tests/push-channel.test.ts`

**Interfaces:**
- Consumes: Task 1 `pushService.listForUser`, `deleteByEndpoint`, `isPushConfigured`; existing `NotificationChannelAdapter`, `isModuleEnabled` (whatever `modules.service.ts` exports for server-side checks — reuse it).
- Produces: `pushChannel: NotificationChannelAdapter` with `channel = 'PUSH'`, `isConfigured() = pushService.isPushConfigured()`, `addressFor(to) = to.userId`, `send(to, message, ctx)`.
- Payload sent to the browser (JSON, ≤ 3 KB): `{ title: message.subject ?? 'PeopleNIT SMS', body: message.body (trim to 240 chars), url: ctx.data?.url ?? '/notifications', tag: ctx.templateKey }`. TTL 24 h, urgency `high` for `ABSENCE_ALERT` and `FEE_TRX_REJECTED`, else `normal`.

- [ ] **Step 1: Write failing tests** (mock `web-push` with `jest.mock('web-push')`): `sends one push per subscription`; `410 from one endpoint deletes that row and result.ok is true when another succeeded` (Review Focus 2); `all endpoints 410 → ok:false, rows deleted, not retried`; `no subscriptions → skipped 'no push subscription'`; `module push_notifications off → skipped 'module off'` (Review Focus 3); `not configured → isConfigured false`; `renderTemplate(inst, 'ABSENCE_ALERT', 'PUSH') returns the IN_APP text`; `DEFAULT_CHANNELS includes PUSH for ABSENCE_ALERT, FEE_REMINDER, PAYMENT_RECEIVED, FEE_TRX_REJECTED, RESULTS_PUBLISHED, EVENT_PUBLISHED, MESSAGE_RECEIVED, APPOINTMENT_CONFIRMED, APPOINTMENT_REMINDER, LEAVE_APPROVED, LEAVE_REJECTED`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** In `renderTemplate`, look up overrides and defaults with `channel === 'PUSH' ? 'IN_APP' : channel`. Add `'PUSH'` to the listed `DEFAULT_CHANNELS` entries only. Make sure `notification-templates-completeness.test.ts` does not demand PUSH templates (adjust it to treat PUSH as using IN_APP). If the T9 appointment service passes explicit channels, append `PUSH` where it appends `IN_APP`. Check how P1b "payment approved" notifies and that it hits one of the listed types; note the type in the feature doc.
- [ ] **Step 4: Run** this file plus `notifications.test.ts`, `notification-templates-completeness.test.ts`, `p2b-guardian-notify.test.ts`, `reminder-notifications.test.ts` → all PASS. `npx tsc --noEmit` → 0.
- [ ] **Step 5: Commit** `feat(push): web push channel for attendance, fees, results, notices, messages`.

### Task 3: Browser side: service worker push, opt-in prompt, settings toggle

**Files:**
- Create: `frontend/public/push-sw.js` (plain JS: `push` → `showNotification(title, { body, icon: '/pwa-192.png', badge: '/pwa-badge-96.png', tag, data: { url } })`; `notificationclick` → focus an open client and navigate to `data.url`, else `clients.openWindow(url)`; same-origin URLs only)
- Modify: `frontend/vite.config.mts` (`workbox.importScripts: ['push-sw.js']`, add `push-sw.js` to `includeAssets`)
- Create: `frontend/src/pwa/push.logic.ts` (pure), `frontend/src/pwa/push.api.ts`, `frontend/src/pwa/usePush.ts`, `frontend/src/components/push/PushOptInCard.tsx`
- Modify: the notification preferences screen (find via `docs/CODEMAP.md` "Notifications") to add the toggle; the signed-in layout to mount `PushOptInCard` lazily; `frontend/src/i18n/bn.ts`; logout flow (call unsubscribe before clearing auth)
- Test: `frontend/src/pwa/__tests__/push.logic.test.ts`

**Interfaces:**
- Consumes: Task 1 routes.
- Produces: `pushSupport(): 'supported' | 'unsupported' | 'denied'`; `shouldShowOptIn(state: { support; permission: NotificationPermission; subscribed: boolean; dismissedAt: number | null; now: number }): boolean` (true only when supported, permission `default`, not subscribed, and not dismissed in the last 14 days); `urlBase64ToUint8Array(base64: string): Uint8Array`; hook `usePush(): { support, subscribed, busy, enable(): Promise<void>, disable(): Promise<void> }`.

- [ ] **Step 1: Write failing tests** for `shouldShowOptIn` (each false case + the true case, 14-day boundary), `urlBase64ToUint8Array` (known VAPID key → 65 bytes), `pushSupport` with `PushManager` missing → `'unsupported'` (Review Focus 5).
- [ ] **Step 2: Run** the frontend test runner on that file (same command the existing `src/pwa/__tests__` use) → FAIL.
- [ ] **Step 3: Implement.** Opt-in card copy: EN "Get alerts on this phone: absence, fees, results and notices. Free, no SMS needed." / BN "এই ফোনে নোটিফিকেশন পান: অনুপস্থিতি, ফি, ফলাফল ও নোটিশ। বিনামূল্যে, এসএমএস লাগবে না।" Buttons "Turn on" (ink pill) / "Not now". Toggle label "Push notifications on this device" / "এই ডিভাইসে পুশ নোটিফিকেশন"; unsupported text "Not supported on this device" / "এই ডিভাইসে সমর্থিত নয়". `enable()` asks permission only from a click. Card shows after sign-in, never on public/site pages, never when `enabled:false` from `/push/public-key`. Logout calls `disable()` with a 2 s timeout and never blocks logout (Review Focus 1).
- [ ] **Step 4: Run** tests → PASS; `npx tsc --noEmit` in frontend → 0; `npx vite build` → success and `dist/sw.js` contains `importScripts("push-sw.js")`; `node scripts/check-brand.cjs` → clean.
- [ ] **Step 5: Manual check** on local preview (`scripts/dev-local.cmd sms_preview` + `npm run dev` with local VAPID keys from `npx web-push generate-vapid-keys`): turn on in Chrome, trigger an absence for a test student's guardian, a system notification appears and clicking it opens the right page.
- [ ] **Step 6: Commit** `feat(push): opt-in card, device toggle and service-worker push handler`.

### Task 4: App icons

**Files:**
- Create: `frontend/public/pwa-192.png`, `pwa-512.png`, `pwa-maskable-512.png` (logo inside the 80% safe zone on `#0a0a0a`), `pwa-badge-96.png` (white monochrome on transparent), `apple-touch-icon.png` (180)
- Create: `scripts/make-icons.cjs` (renders from `frontend/public/favicon.svg` with `sharp`, run once; `sharp` as a root devDependency)
- Modify: `frontend/src/pwa/manifest.ts` (list the PNGs with `purpose: 'any'` / `'maskable'`, keep the SVG), `frontend/index.html` (apple-touch-icon link)

- [ ] **Step 1:** Run `node scripts/make-icons.cjs` → 5 PNGs at the stated sizes (check with `node -e` reading `sharp(...).metadata()`).
- [ ] **Step 2:** `npx vite build` → manifest in `dist/manifest.webmanifest` lists all icons; Chrome DevTools → Application → Manifest shows no icon warnings on local preview.
- [ ] **Step 3: Commit** `feat(pwa): PNG and maskable icons for Play Store and install`.

### Task 5: Android app (Trusted Web Activity)

**Files:**
- Create: `android/twa-manifest.json` and the Bubblewrap-generated Gradle project in `android/`
- Create: `frontend/public/.well-known/assetlinks.json`
- Modify: `.gitignore` (`*.jks`, `*.keystore`, `android/app/build/`, `android/.gradle/`, `*.aab`, `*.apk`), `frontend/vercel.json` only if `/.well-known/assetlinks.json` gets rewritten to `index.html` (it must be served as `application/json`)
- Create: `docs/android/PLAY_STORE.md`

**Interfaces:**
- Consumes: Task 4 icons (`https://school.takesolutiontoday.com/pwa-512.png`, maskable, badge).
- twa-manifest values: `packageId: com.peoplenit.sms`, `host: school.takesolutiontoday.com`, `startUrl: /`, `name: PeopleNIT SMS`, `launcherName: PeopleNIT`, `themeColor: #0a0a0a`, `navigationColor: #0a0a0a`, `backgroundColor: #0a0a0a`, `display: standalone`, `orientation: portrait`, `enableNotifications: true`, `fallbackType: customtabs`, `appVersionCode: 1`, `appVersionName: 1.0.0`, `signingKey.path: %USERPROFILE%/peoplenit-keys/peoplenit-upload.jks`, `alias: upload`, `minSdkVersion: 23`.

- [ ] **Step 1:** `npx @bubblewrap/cli doctor`; let Bubblewrap install JDK 17 and the Android SDK into its default folder (about 1 GB, one time).
- [ ] **Step 2:** Create the keystore with `keytool -genkeypair -alias upload -keyalg RSA -keysize 2048 -validity 10000` at the path above, with a random 24-char password saved to `%USERPROFILE%\peoplenit-keys\PASSWORDS.txt` (never in the repo).
- [ ] **Step 3:** Generate the project from the twa-manifest values, then `bubblewrap build` with `BUBBLEWRAP_KEYSTORE_PASSWORD`/`BUBBLEWRAP_KEY_PASSWORD` set → `app-release-bundle.aab` and `app-release-signed.apk` (copy both to `%USERPROFILE%\peoplenit-keys\build\`, not the repo).
- [ ] **Step 4:** `bubblewrap fingerprint` → SHA-256 of the upload key → write `assetlinks.json` (`delegate_permission/common.handle_all_urls`, package `com.peoplenit.sms`). Add a comment-free second fingerprint slot to fill once Play App Signing exists (documented in PLAY_STORE.md).
- [ ] **Step 5:** `npx vite build` → `dist/.well-known/assetlinks.json` exists. Install the APK on an Android phone or emulator if available: app opens full-screen with no browser bar **only after** assetlinks is live on the domain; before that it shows a URL bar (expected, note it).
- [ ] **Step 6:** Write `PLAY_STORE.md`: owner steps (create Play developer account $25, create app, upload .aab, add Play App Signing SHA-256 to assetlinks then redeploy frontend), store listing text EN+BN (short ≤ 80 chars, full ≤ 4000), category Education, privacy policy URL (`/legal/privacy`), Data safety answers (collects name, phone, email, photos; encrypted in transit; account deletion request path), content rating, screenshots list (phone 1080×1920: sign-in, dashboard, attendance, fees, parent portal, results), how to ship an update (bump `appVersionCode`, `bubblewrap update && bubblewrap build`), and **back up the keystore + passwords now**.
- [ ] **Step 7: Commit** `feat(android): Play Store app (TWA) for school.takesolutiontoday.com`.

### Task 6: Keep production awake, region and backup check (read-only)

**Files:**
- Create: `docs/deploy/ALWAYS_ON.md`

- [ ] **Step 1:** In the owner's Render dashboard (Chrome, read-only): note the prod service region, and whether the test service `peoplenit-sms` is in the same workspace (shares the 750 free hours). In Neon (read-only): region, compute auto-suspend setting, restore/history window.
- [ ] **Step 2:** Write `ALWAYS_ON.md`: free uptime monitor setup (UptimeRobot free, HTTP monitor on `https://peoplenit-sms-prod.onrender.com/health`, 5-minute interval, email alerts to the owner); the 750-hour rule and what to do with the test service; region finding (if Render and Neon are in different regions, estimate the added time per page and propose a separate owner-approved move); Neon restore window and a restore drill (branch from a point in time → check row counts → delete branch).
- [ ] **Step 3:** Owner-only steps go into STATUS "Waiting on owner": sign up for the monitor (or approve me doing it in their browser), suspend or move the test service when not testing.
- [ ] **Step 4: Commit** `docs: always-on on free Render, region and backup findings`.

### Task 7: Verify, merge, regression check

- [ ] **Step 1:** `superpowers:requesting-code-review` on the branch; fix real findings.
- [ ] **Step 2:** `/verify` (empty-DB migration replay + drift, tsc both workspaces, vite build, Task 1–3 tests and the related notification tests), merge into `Habib`, update `sms_preview`.
- [ ] **Step 3:** Regression walk on local preview in the browser: sign in as admin, teacher, guardian; dashboard, students, admission, fees (invoice, P1b TrxID submit + approve → push arrives), attendance (absent → push arrives), results publish, notices/events, messages, appointments, Hifz, coaching, admit cards; Bangla mode spot-check. In the Android app (APK from Task 5): a photo/document upload offers the camera; after closing the app and reopening it the next day the user is still signed in (if the refresh-token lifetime is shorter than 30 days, report it to the owner rather than changing it). Note any break as a bug and fix before release.
- [ ] **Step 4:** Docs: `CHANGELOG.md`, `docs/STATUS.md` (release needs: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` on Render prod — generated fresh for prod, never the local ones), `docs/CODEMAP.md` (push module, android/), `docs/FLOWS.md` (notification flow gains PUSH), `docs/features/push-and-android.md`.
- [ ] **Step 5:** Release only when the owner says so: set VAPID env on Render prod, push `main` on `mine`, then a read-only production check (sign in, dashboard loads, `/push/public-key` returns `enabled:true`, `/.well-known/assetlinks.json` served as JSON) and one test push to the owner's phone.
