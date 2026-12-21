import apiClient from '@/api/client';

export interface PushKeyInfo {
  enabled: boolean;
  publicKey: string | null;
}

export async function fetchPushKey(): Promise<PushKeyInfo> {
  const { data } = await apiClient.get('/push/public-key');
  return data.data as PushKeyInfo;
}

export async function saveSubscription(sub: PushSubscriptionJSON): Promise<void> {
  await apiClient.post('/push/subscribe', { endpoint: sub.endpoint, keys: sub.keys });
}

export async function deleteSubscription(endpoint: string): Promise<void> {
  await apiClient.delete('/push/subscribe', { data: { endpoint } });
}
