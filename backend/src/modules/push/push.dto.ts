import { z } from 'zod';

// Only the browser vendors' push services. Anything else would let a user make
// the server POST to an arbitrary host (internal addresses included).
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com'];

export function isPushServiceUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.port !== '') return false;
    const host = u.hostname.toLowerCase();
    return PUSH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

const Endpoint = z
  .string()
  .url()
  .max(2048)
  .refine(isPushServiceUrl, 'Not a recognised push service endpoint');

export const SubscribeDto = z.object({
  endpoint: Endpoint,
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

export const UnsubscribeDto = z.object({ endpoint: Endpoint });
