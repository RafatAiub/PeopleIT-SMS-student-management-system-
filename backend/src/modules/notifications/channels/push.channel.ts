import webpush from 'web-push';
import { NotificationChannel } from '@prisma/client';
import { env } from '../../../config/env';
import { logger } from '../../../utils/logger';
import * as pushService from '../../push/push.service';
import { isModuleEnabled } from '../../institution/modules.service';
import type { NotificationChannelAdapter, SendResult } from './channel.types';

// =============================================================================
// Web push (VAPID). Free: the browser vendor's push service carries it.
// Runs inside the notification worker like EMAIL/SMS, so a slow push service
// never slows a page. One notification → one push per device the user turned
// push on for. A device the push service reports gone (404/410) is deleted.
// =============================================================================

const BODY_MAX = 240;
const TTL_SECONDS = 24 * 60 * 60;
const SEND_TIMEOUT_MS = 10_000;
// 404/410: gone. 401/403: the subscription no longer matches our VAPID keys. Retrying never helps.
const DEAD_STATUSES = new Set([401, 403, 404, 410]);
const URGENT_TYPES = new Set(['ABSENCE_ALERT', 'FEE_TRX_REJECTED']);

let vapidSet = false;
function ensureVapid(): void {
  if (vapidSet) return;
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);
  vapidSet = true;
}

function linkFrom(data: Record<string, unknown> | undefined): string {
  const link = data?.link ?? data?.url;
  return typeof link === 'string' && link.startsWith('/') ? link : '/';
}

function statusOf(error: unknown): number | undefined {
  const code = (error as { statusCode?: unknown })?.statusCode;
  return typeof code === 'number' ? code : undefined;
}

export const pushChannel: NotificationChannelAdapter = {
  channel: 'PUSH' as NotificationChannel,

  isConfigured: () => pushService.isPushConfigured(),

  addressFor: (to) => to.userId,

  async send(to, message, ctx): Promise<SendResult> {
    if (!(await isModuleEnabled(ctx.institutionId, 'push_notifications'))) {
      return { ok: true, skipped: 'module off' };
    }
    const subs = await pushService.listForUser(ctx.institutionId, to.userId);
    if (subs.length === 0) return { ok: true, skipped: 'no push subscription' };

    ensureVapid();
    const payload = JSON.stringify({
      title: message.subject ?? 'PeopleNIT SMS',
      body: message.body.slice(0, BODY_MAX),
      url: linkFrom(ctx.data),
      tag: ctx.dedupeKey ?? ctx.templateKey,
    });
    // timeout: web-push has none by default, and one hanging push service would
    // otherwise hold the notification worker (and every school's email/SMS) for minutes.
    const options = {
      TTL: TTL_SECONDS,
      urgency: URGENT_TYPES.has(ctx.templateKey) ? 'high' : 'normal',
      timeout: SEND_TIMEOUT_MS,
    } as const;

    const delivered: string[] = [];
    let gone = 0;
    let lastError: string | undefined;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
          delivered.push(s.id);
        } catch (error) {
          const code = statusOf(error);
          if (code !== undefined && DEAD_STATUSES.has(code)) {
            gone++;
            await pushService.deleteByEndpoint(s.endpoint);
          } else {
            lastError = `push service ${code ?? 'error'}`;
            logger.warn('Web push failed', { institutionId: ctx.institutionId, status: code });
          }
        }
      }),
    );

    if (delivered.length > 0) {
      await pushService.markUsed(delivered);
      return { ok: true };
    }
    if (gone === subs.length) return { ok: true, skipped: 'all push subscriptions expired' };
    return { ok: false, error: lastError ?? 'push failed' };
  },
};
