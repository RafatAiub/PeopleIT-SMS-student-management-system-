import { pushSupport, shouldShowOptIn, urlBase64ToUint8Array, OPT_IN_SNOOZE_MS, subscriptionOf } from '../push.logic';

let passed = 0;
function ok(cond: boolean, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  passed++;
}

const DAY = 24 * 60 * 60 * 1000;
const now = 1_800_000_000_000;
const base = { support: 'supported' as const, permission: 'default' as NotificationPermission, subscribed: false, dismissedAt: null, now };

// shouldShowOptIn
ok(OPT_IN_SNOOZE_MS === 14 * DAY, 'snooze is 14 days');
ok(shouldShowOptIn(base) === true, 'supported + not asked + not subscribed → show');
ok(shouldShowOptIn({ ...base, support: 'unsupported' }) === false, 'unsupported device → hide');
ok(shouldShowOptIn({ ...base, permission: 'denied' }) === false, 'blocked in browser → hide');
ok(shouldShowOptIn({ ...base, permission: 'granted', subscribed: true }) === false, 'already on → hide');
ok(shouldShowOptIn({ ...base, permission: 'granted', subscribed: false }) === true, 'granted but no subscription (e.g. after sign-out) → show');
ok(shouldShowOptIn({ ...base, dismissedAt: now - 13 * DAY }) === false, 'dismissed 13 days ago → hide');
ok(shouldShowOptIn({ ...base, dismissedAt: now - 14 * DAY }) === true, 'dismissed 14 days ago → show again');

// urlBase64ToUint8Array: a real VAPID public key is 65 bytes starting with 0x04
const key = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';
const bytes = urlBase64ToUint8Array(key);
ok(bytes.length === 65, 'VAPID key decodes to 65 bytes');
ok(bytes[0] === 4, 'uncompressed point prefix 0x04');

// pushSupport
ok(pushSupport({}) === 'unsupported', 'no serviceWorker / PushManager → unsupported');
ok(pushSupport({ serviceWorker: true, PushManager: true, Notification: { permission: 'default' } }) === 'supported', 'all present → supported');
ok(pushSupport({ serviceWorker: true, PushManager: true, Notification: { permission: 'denied' } }) === 'denied', 'blocked → denied');
ok(pushSupport({ serviceWorker: true, Notification: { permission: 'default' } }) === 'unsupported', 'no PushManager (iPhone Safari tab) → unsupported');

// subscriptionOf never throws (iPhone Safari < 16.4 has a service worker but no pushManager)
async function asyncChecks() {
  ok((await subscriptionOf(undefined)) === null, 'no registration → null');
  ok((await subscriptionOf({} as ServiceWorkerRegistration)) === null, 'registration without pushManager → null');
  const failing = { pushManager: { getSubscription: () => Promise.reject(new Error('boom')) } } as unknown as ServiceWorkerRegistration;
  ok((await subscriptionOf(failing)) === null, 'getSubscription rejects → null');
  const sub = { endpoint: 'x' } as PushSubscription;
  const working = { pushManager: { getSubscription: () => Promise.resolve(sub) } } as unknown as ServiceWorkerRegistration;
  ok((await subscriptionOf(working)) === sub, 'returns the subscription');
}

asyncChecks().then(() => console.log(`push: ${passed} checks passed`)).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
