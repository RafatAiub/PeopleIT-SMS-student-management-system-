/**
 * Parent loop (gap review D): pure planning of an on-demand school SMS batch.
 * Decides, before anything is queued, who gets a text and why the rest don't,
 * so the prompt can report an honest result and a second press never re-texts.
 */
import { planSmsBatch, isRetryablePrior, type SmsUnit } from '../src/modules/sms-credits/schoolSmsBatch.logic';

const u = (id: string, over: Partial<SmsUnit> = {}): SmsUnit => ({ id, hasPhone: true, optedOut: false, prior: null, ...over });

describe('isRetryablePrior', () => {
  it('nothing before → not a retry', () => expect(isRetryablePrior(null)).toBe(false));
  it('FAILED can be retried', () => expect(isRetryablePrior({ status: 'FAILED', error: 'gateway 500' })).toBe(true));
  it('SKIPPED for no credits can be retried', () =>
    expect(isRetryablePrior({ status: 'SKIPPED', error: 'INSUFFICIENT_CREDITS: not enough SMS credits' })).toBe(true));
  it('SKIPPED because the gateway was off can be retried', () =>
    expect(isRetryablePrior({ status: 'SKIPPED', error: 'SKIPPED: SMS gateway not configured' })).toBe(true));
  it('SKIPPED for no phone is not retried', () =>
    expect(isRetryablePrior({ status: 'SKIPPED', error: 'recipient has no SMS address on file' })).toBe(false));
  it('SKIPPED for opt-out is not retried', () =>
    expect(isRetryablePrior({ status: 'SKIPPED', error: 'recipient opted out of this channel' })).toBe(false));
  it('SKIPPED for an invalid number is not retried', () =>
    expect(isRetryablePrior({ status: 'SKIPPED', error: 'INVALID_NUMBER: invalid BD mobile number' })).toBe(false));
  it('SENT / QUEUED are not retries', () => {
    expect(isRetryablePrior({ status: 'SENT', error: null })).toBe(false);
    expect(isRetryablePrior({ status: 'QUEUED', error: null })).toBe(false);
  });
});

describe('planSmsBatch', () => {
  it('everyone reachable, credits not enforced → all sent', () => {
    const p = planSmsBatch([u('a'), u('b')], null);
    expect(p).toEqual({ send: ['a', 'b'], reset: [], noPhone: 0, optedOut: 0, alreadySent: 0, blockedNoCredits: 0 });
  });

  it('no phone and opted out are counted, not sent', () => {
    const p = planSmsBatch([u('a', { hasPhone: false }), u('b', { optedOut: true }), u('c')], null);
    expect(p.send).toEqual(['c']);
    expect(p.noPhone).toBe(1);
    expect(p.optedOut).toBe(1);
  });

  it('already sent or still queued → never sent again', () => {
    const p = planSmsBatch(
      [u('a', { prior: { status: 'SENT', error: null } }), u('b', { prior: { status: 'QUEUED', error: null } }), u('c')],
      null,
    );
    expect(p.send).toEqual(['c']);
    expect(p.alreadySent).toBe(2);
  });

  it('already sent wins even if the phone was removed since', () => {
    const p = planSmsBatch([u('a', { hasPhone: false, prior: { status: 'SENT', error: null } })], null);
    expect(p.alreadySent).toBe(1);
    expect(p.noPhone).toBe(0);
  });

  it('a retryable earlier skip is sent again and its row reset', () => {
    const p = planSmsBatch([u('a', { prior: { status: 'SKIPPED', error: 'INSUFFICIENT_CREDITS' } })], null);
    expect(p.send).toEqual(['a']);
    expect(p.reset).toEqual(['a']);
  });

  it('an earlier invalid-number skip counts as no usable phone', () => {
    const p = planSmsBatch([u('a', { prior: { status: 'SKIPPED', error: 'INVALID_NUMBER: x' } })], null);
    expect(p.send).toEqual([]);
    expect(p.noPhone).toBe(1);
  });

  it('credits cap: the rest are blocked, in order', () => {
    const p = planSmsBatch([u('a'), u('b'), u('c', { hasPhone: false }), u('d')], 2);
    expect(p.send).toEqual(['a', 'b']);
    expect(p.blockedNoCredits).toBe(1);
    expect(p.noPhone).toBe(1);
  });

  it('zero credits → all reachable are blocked', () => {
    const p = planSmsBatch([u('a'), u('b')], 0);
    expect(p.send).toEqual([]);
    expect(p.blockedNoCredits).toBe(2);
  });

  it('reset only lists rows that are actually sent', () => {
    const p = planSmsBatch(
      [u('a'), u('b', { prior: { status: 'FAILED', error: 'x' } })],
      1,
    );
    expect(p.send).toEqual(['a']);
    expect(p.reset).toEqual([]);
    expect(p.blockedNoCredits).toBe(1);
  });
});
