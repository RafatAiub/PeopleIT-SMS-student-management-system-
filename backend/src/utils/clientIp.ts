import type { Request } from 'express';

/**
 * The client IP as Express resolved it (sec-fixes-2). `req.ip` honours the
 * app's "trust proxy" setting (TRUST_PROXY, config/trustProxy.ts), so a
 * client can only influence it as far as the trusted proxies allow. Never
 * read X-Forwarded-For directly — its left-most entry is whatever the client
 * sent. IPv4-mapped IPv6 ("::ffff:1.2.3.4") is shortened to "1.2.3.4".
 */
export function requestIp(req: Pick<Request, 'ip'> & { socket?: { remoteAddress?: string } }): string | null {
  const raw = req.ip || req.socket?.remoteAddress || '';
  const cleaned = raw.replace(/^::ffff:/, '').slice(0, 64);
  return cleaned || null;
}
