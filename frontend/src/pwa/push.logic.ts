// =============================================================================
// Web push: pure decisions (no React, no network), unit-tested in
// __tests__/push.test.ts.
// =============================================================================

export type PushSupport = 'supported' | 'unsupported' | 'denied';

/** "Not now" hides the opt-in card for this long. */
export const OPT_IN_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

/** The parts of the browser this needs; injectable so it can be tested in Node. */
export interface PushEnv {
  serviceWorker?: unknown;
  PushManager?: unknown;
  Notification?: { permission: NotificationPermission };
}

export function browserPushEnv(): PushEnv {
  if (typeof window === 'undefined') return {};
  return {
    serviceWorker: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
    PushManager: 'PushManager' in window ? window.PushManager : undefined,
    Notification: 'Notification' in window ? window.Notification : undefined,
  };
}

export function pushSupport(env: PushEnv = browserPushEnv()): PushSupport {
  if (!env.serviceWorker || !env.PushManager || !env.Notification) return 'unsupported';
  return env.Notification.permission === 'denied' ? 'denied' : 'supported';
}

export function shouldShowOptIn(state: {
  support: PushSupport;
  permission: NotificationPermission;
  subscribed: boolean;
  dismissedAt: number | null;
  now: number;
}): boolean {
  if (state.support !== 'supported' || state.permission === 'denied' || state.subscribed) return false;
  if (state.dismissedAt !== null && state.now - state.dismissedAt < OPT_IN_SNOOZE_MS) return false;
  return true;
}

/** VAPID public key (base64url) → bytes for pushManager.subscribe(). */
export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * This device's push subscription, or null. Never throws: iPhone Safari before
 * 16.4 and old WebViews have a service worker registration without pushManager.
 */
export async function subscriptionOf(reg: ServiceWorkerRegistration | undefined | null): Promise<PushSubscription | null> {
  try {
    return (await reg?.pushManager?.getSubscription()) ?? null;
  } catch {
    return null;
  }
}
