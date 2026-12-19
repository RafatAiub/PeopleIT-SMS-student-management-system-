import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { UserRole } from '@prisma/client';
import { SubmitApplicationDto, RejectApplicationDto, SignupDto, VerifySignupDto, ResendSignupDto } from './institution-application.dto';
import * as applicationController from './institution-application.controller';
import { requireTurnstile } from './turnstile'; // P7

const router = Router();

// Public self-service application form — the link Super Admin shares.
// Bot protection: IP rate limit (middleware/rateLimits.ts) plus Cloudflare
// Turnstile when TURNSTILE_SECRET_KEY is set (skipped when unset).
router.post(
  '/apply',
  requireTurnstile,
  validate({ body: SubmitApplicationDto }),
  applicationController.submitApplication
);

// 2026-12-20: self-serve sign-up from the website (no approval). Same bot protection.
router.post('/signup', requireTurnstile, validate({ body: SignupDto }), applicationController.signup);
// Step 2 (code from the email) and "send a new code". Own IP limit in rateLimits.ts.
router.post('/signup/verify', validate({ body: VerifySignupDto }), applicationController.verifySignupCode);
router.post('/signup/resend', validate({ body: ResendSignupDto }), applicationController.resendSignup);

// Review queue — Super Admin only
router.get('/', authenticate, requireRole(UserRole.SUPER_ADMIN), applicationController.listApplications);
router.get('/:id', authenticate, requireRole(UserRole.SUPER_ADMIN), applicationController.getApplication);
router.post('/:id/approve', authenticate, requireRole(UserRole.SUPER_ADMIN), applicationController.approveApplication);
router.post('/:id/resend-setup-link', authenticate, requireRole(UserRole.SUPER_ADMIN), applicationController.resendSetupLink);
router.post(
  '/:id/reject',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  validate({ body: RejectApplicationDto }),
  applicationController.rejectApplication
);

export default router;
