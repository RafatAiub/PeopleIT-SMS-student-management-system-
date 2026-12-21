// =============================================================================
// Web push channel adapter. web-push, the subscription store and the module
// switch are mocked; this tests the adapter's decisions only.
// =============================================================================

jest.mock('web-push', () => ({
  __esModule: true,
  default: { setVapidDetails: jest.fn(), sendNotification: jest.fn() },
}));
jest.mock('../src/modules/push/push.service', () => ({
  isPushConfigured: jest.fn(() => true),
  listForUser: jest.fn(),
  deleteByEndpoint: jest.fn(),
  markUsed: jest.fn(),
}));
jest.mock('../src/modules/institution/modules.service', () => ({
  isModuleEnabled: jest.fn(async () => true),
}));
jest.mock('../src/modules/notifications/notifications.repository', () => ({
  findTemplate: jest.fn(async () => null),
}));

import webpush from 'web-push';
import * as pushService from '../src/modules/push/push.service';
import { isModuleEnabled } from '../src/modules/institution/modules.service';
import { pushChannel } from '../src/modules/notifications/channels/push.channel';
import { channelFor } from '../src/modules/notifications/channels';
import { renderTemplate } from '../src/modules/notifications/renderer';
import { DEFAULT_CHANNELS, withPush } from '../src/modules/notifications/notifications.service';

const send = webpush.sendNotification as jest.Mock;
const list = pushService.listForUser as jest.Mock;
const del = pushService.deleteByEndpoint as jest.Mock;
const moduleOn = isModuleEnabled as jest.Mock;

const sub = (n: number) => ({ id: `s${n}`, endpoint: `https://push.test/${n}`, p256dh: 'p', auth: 'a' });
const to = { userId: 'u1', name: 'Rahim' };
const msg = { subject: 'Absent today', body: 'Karim was absent today.' };
const ctx = { institutionId: 'i1', templateKey: 'ABSENCE_ALERT', dedupeKey: 'i1:ABSENCE_ALERT:u1:PUSH:att1', data: { link: '/attendance' } };
const gone = (code: number) => Object.assign(new Error('gone'), { statusCode: code });

beforeEach(() => {
  jest.clearAllMocks();
  moduleOn.mockResolvedValue(true);
  (pushService.isPushConfigured as jest.Mock).mockReturnValue(true);
});

describe('push channel adapter', () => {
  it('is registered for the PUSH channel and addresses the user id', () => {
    expect(channelFor('PUSH' as never)).toBe(pushChannel);
    expect(pushChannel.addressFor(to)).toBe('u1');
  });

  it('isConfigured follows the VAPID keys', () => {
    (pushService.isPushConfigured as jest.Mock).mockReturnValue(false);
    expect(pushChannel.isConfigured()).toBe(false);
  });

  it('sends one push per subscription with the link, a per-event tag and high urgency for absence', async () => {
    list.mockResolvedValue([sub(1), sub(2)]);
    send.mockResolvedValue({ statusCode: 201 });
    const r = await pushChannel.send(to, msg, ctx);
    expect(r.ok).toBe(true);
    expect(r.skipped).toBeUndefined();
    expect(send).toHaveBeenCalledTimes(2);
    const [target, payload, opts] = send.mock.calls[0];
    expect(target).toEqual({ endpoint: 'https://push.test/1', keys: { p256dh: 'p', auth: 'a' } });
    expect(JSON.parse(payload)).toEqual({ title: 'Absent today', body: 'Karim was absent today.', url: '/attendance', tag: ctx.dedupeKey });
    expect(opts).toMatchObject({ TTL: 86400, urgency: 'high' });
    expect(pushService.markUsed).toHaveBeenCalledWith(['s1', 's2']);
  });

  it('a 410 on one device deletes that row and still counts as sent', async () => {
    list.mockResolvedValue([sub(1), sub(2)]);
    send.mockRejectedValueOnce(gone(410)).mockResolvedValueOnce({ statusCode: 201 });
    const r = await pushChannel.send(to, msg, ctx);
    expect(r.ok).toBe(true);
    expect(del).toHaveBeenCalledWith('https://push.test/1');
  });

  it('every device gone (404/410) → rows deleted, recorded as skipped, not retried', async () => {
    list.mockResolvedValue([sub(1), sub(2)]);
    send.mockRejectedValueOnce(gone(404)).mockRejectedValueOnce(gone(410));
    const r = await pushChannel.send(to, msg, ctx);
    expect(r).toEqual({ ok: true, skipped: 'all push subscriptions expired' });
    expect(del).toHaveBeenCalledTimes(2);
  });

  it('every send has a 10 s timeout so one hanging push service cannot stall the queue', async () => {
    list.mockResolvedValue([sub(1)]);
    send.mockResolvedValue({ statusCode: 201 });
    await pushChannel.send(to, msg, ctx);
    expect(send.mock.calls[0][2]).toMatchObject({ timeout: 10000 });
  });

  it.each([401, 403])('a %i (keys changed / subscription invalid) deletes that device', async (code) => {
    list.mockResolvedValue([sub(1)]);
    send.mockRejectedValueOnce(gone(code));
    expect(await pushChannel.send(to, msg, ctx)).toEqual({ ok: true, skipped: 'all push subscriptions expired' });
    expect(del).toHaveBeenCalledWith('https://push.test/1');
  });

  it('a temporary push-service error fails so the queue retries', async () => {
    list.mockResolvedValue([sub(1)]);
    send.mockRejectedValueOnce(gone(503));
    const r = await pushChannel.send(to, msg, ctx);
    expect(r.ok).toBe(false);
    expect(del).not.toHaveBeenCalled();
  });

  it('no subscriptions → skipped', async () => {
    list.mockResolvedValue([]);
    expect(await pushChannel.send(to, msg, ctx)).toEqual({ ok: true, skipped: 'no push subscription' });
  });

  it('school switched push off → skipped, nothing sent', async () => {
    moduleOn.mockResolvedValue(false);
    list.mockResolvedValue([sub(1)]);
    expect(await pushChannel.send(to, msg, ctx)).toEqual({ ok: true, skipped: 'module off' });
    expect(send).not.toHaveBeenCalled();
  });

  it('long bodies are trimmed to 240 characters; a missing link opens the dashboard (/); normal urgency otherwise', async () => {
    list.mockResolvedValue([sub(1)]);
    send.mockResolvedValue({ statusCode: 201 });
    await pushChannel.send(to, { body: 'x'.repeat(500) }, { ...ctx, templateKey: 'RESULTS_PUBLISHED', data: undefined });
    const [, payload, opts] = send.mock.calls[0];
    const p = JSON.parse(payload);
    expect(p.body.length).toBe(240);
    expect(p.title).toBe('PeopleNIT SMS');
    expect(p.url).toBe('/');
    expect(opts.urgency).toBe('normal');
  });
});

describe('push templates and default channels', () => {
  it('PUSH renders with the IN_APP template', async () => {
    const push = await renderTemplate('i1', 'ABSENCE_ALERT', 'PUSH', { studentName: 'Karim', date: '21 Dec', institutionName: 'Test' });
    const inApp = await renderTemplate('i1', 'ABSENCE_ALERT', 'IN_APP', { studentName: 'Karim', date: '21 Dec', institutionName: 'Test' });
    expect(push).toEqual(inApp);
  });

  it.each([
    'ABSENCE_ALERT', 'FEE_REMINDER', 'PAYMENT_RECEIVED', 'FEE_TRX_REJECTED', 'RESULTS_PUBLISHED', 'EVENT_PUBLISHED',
    'MESSAGE_RECEIVED', 'APPOINTMENT_CONFIRMED', 'APPOINTMENT_REMINDER', 'LEAVE_APPROVED', 'LEAVE_REJECTED',
  ] as const)('%s goes out on PUSH by default', (type) => {
    expect(DEFAULT_CHANNELS[type]).toContain('PUSH');
  });

  it('push follows in-app when a caller passes its own channels (attendance, results, appointments)', () => {
    expect(withPush('ABSENCE_ALERT', ['IN_APP', 'SMS'])).toEqual(['IN_APP', 'SMS', 'PUSH']);
    expect(withPush('RESULTS_PUBLISHED', ['IN_APP', 'EMAIL'])).toEqual(['IN_APP', 'EMAIL', 'PUSH']);
    expect(withPush('ABSENCE_ALERT', ['IN_APP', 'PUSH'])).toEqual(['IN_APP', 'PUSH']);
  });

  it('no push without in-app, and none for types that never push', () => {
    expect(withPush('ABSENCE_ALERT', ['SMS'])).toEqual(['SMS']);
    expect(withPush('INVOICE_ISSUED', ['IN_APP', 'EMAIL'])).toEqual(['IN_APP', 'EMAIL']);
    expect(withPush('SUBSCRIPTION_SUSPENDED', ['IN_APP'])).toEqual(['IN_APP']);
  });
});
