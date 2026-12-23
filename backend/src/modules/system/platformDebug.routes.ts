import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { successResponse } from '../../utils/response';

// =============================================================================
// sec-fixes S2 — GET /api/v1/platform/debug/client-ip (SUPER_ADMIN only).
// Shows how this server sees the caller's address so the real proxy hop count
// can be measured on a deployed host before TRUST_PROXY is changed there
// (steps in docs/features/sec-fixes.md). Read-only; no tenant data.
// =============================================================================

const router = Router();

router.use(authenticate, requireRole(UserRole.SUPER_ADMIN));

/** Number of comma-separated entries in X-Forwarded-For (0 when absent). */
export function xffHopCount(header: string | string[] | undefined): number {
  const raw = Array.isArray(header) ? header.join(',') : header ?? '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean).length;
}

router.get('/client-ip', (req, res) => {
  successResponse(
    res,
    {
      ip: req.ip ?? null,
      ips: req.ips,
      remoteAddress: req.socket?.remoteAddress ?? null,
      xffHops: xffHopCount(req.headers['x-forwarded-for']),
      trustProxy: req.app.get('trust proxy') ?? false,
      trustProxyEnv: process.env.TRUST_PROXY ?? null,
    },
    'Client IP as seen by this server',
  );
});

export default router;
