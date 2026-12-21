import { z } from 'zod';

const Endpoint = z
  .string()
  .url()
  .max(2048)
  .refine((u) => u.startsWith('https://'), 'Push endpoint must be https');

export const SubscribeDto = z.object({
  endpoint: Endpoint,
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

export const UnsubscribeDto = z.object({ endpoint: Endpoint });
