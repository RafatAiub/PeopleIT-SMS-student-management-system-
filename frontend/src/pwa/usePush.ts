import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useModuleEnabled } from '@/hooks/useModules';
import { pushSupport, subscriptionOf, urlBase64ToUint8Array, type PushSupport } from './push.logic';
import { fetchPushKey, saveSubscription, deleteSubscription } from './push.api';

// =============================================================================
// Web push on this device. Permission is only ever asked from a click.
// Not offered during a support session (the device belongs to the support
// person, not the school user) or to a super admin with no school.
// =============================================================================

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  return subscriptionOf(reg);
}

export function usePush() {
  const { user, isAuthenticated, supportSession } = useAuthStore();
  const moduleOn = useModuleEnabled('push_notifications');
  const eligible = isAuthenticated && !supportSession && Boolean(user?.institutionId) && moduleOn;

  const key = useQuery({
    queryKey: ['push', 'public-key'],
    queryFn: fetchPushKey,
    enabled: eligible,
    staleTime: 60 * 60 * 1000,
  });

  const [support, setSupport] = useState<PushSupport>(() => pushSupport());
  const supported = support === 'supported';
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!eligible || !supported) return;
    let cancelled = false;
    void currentSubscription().then(async (sub) => {
      if (cancelled) return;
      setSubscribed(Boolean(sub));
      // Re-send on every sign-in so a device that moved to this user is theirs on the server too.
      if (sub) await saveSubscription(sub.toJSON()).catch(() => undefined);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [eligible, supported, user?.id]);

  const available = eligible && key.data?.enabled === true && Boolean(key.data.publicKey);

  const enable = useCallback(async () => {
    if (!available || !key.data?.publicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      setSupport(pushSupport());
      if (permission !== 'granted') return;
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key.data.publicKey) as BufferSource,
        }));
      await saveSubscription(sub.toJSON());
      setSubscribed(true);
    } finally {
      setBusy(false);
    }
  }, [available, key.data]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      await disablePushOnThisDevice();
      setSubscribed(false);
    } finally {
      setBusy(false);
    }
  }, []);

  return { support, available, subscribed, busy, enable, disable };
}

/**
 * Stops push on this device: tells the server, then unsubscribes in the
 * browser. Used by sign-out with a short timeout, so it can never block it.
 */
export async function disablePushOnThisDevice(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await deleteSubscription(sub.endpoint).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}
