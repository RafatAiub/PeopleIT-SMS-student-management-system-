import { Router } from 'express';
import { z } from 'zod';
import { UserController } from './user.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { validate } from '../../middleware/validate.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { UserRole } from '@prisma/client';
import { CreateUserSchema, UpdateUserSchema, ChangePasswordSchema } from './user.dto';
import * as userSecurity from './user.security.service';
import { successResponse } from '../../utils/response';

const router = Router();

/**
 * The approver may correct the role the applicant asked for. Restricted to the
 * same non-privileged subset registration allows — granting ADMIN or
 * ACCOUNTANT is a deliberate act that belongs in full user management, not in
 * a one-click approval queue.
 */
const ApproveRegistrationSchema = z.object({
  role: z.enum([UserRole.STUDENT, UserRole.GUARDIAN, UserRole.TEACHER]).optional(),
});

// Secure all endpoints
router.use(
  authenticate,
  setTenant,
  auditLog,
  // T6 role grid (staff & users). Search and change-password are self-service.
  rights('staff', {
    skip: [{ path: /^\/search$/ }, { path: /^\/change-password$/ }],
    rules: [{ method: 'POST', path: /\/(approve|reject)$/, action: 'approve' }],
  }),
);

// Search users (available to any authenticated user)
router.get(
  '/search',
  UserController.searchUsers
);

// Change password (available to any authenticated user)
router.post(
  '/change-password',
  validate({ body: ChangePasswordSchema }),
  UserController.changePassword
);

// Approval queue for self-registered users. Mounted before '/:id' so
// 'pending-registrations' is not swallowed by the id parameter.
router.get(
  '/pending-registrations',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  UserController.listPendingRegistrations
);

router.post(
  '/pending-registrations/:id/approve',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  validate({ body: ApproveRegistrationSchema }),
  UserController.approveRegistration
);

router.post(
  '/pending-registrations/:id/reject',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  UserController.rejectRegistration
);

// Admin-only user management
router.post(
  '/',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  validate({ body: CreateUserSchema }),
  UserController.createUser
);

router.get(
  '/:id',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  UserController.getUser
);

router.get(
  '/',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  UserController.listUsers
);

router.put(
  '/:id',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  validate({ body: UpdateUserSchema }),
  UserController.updateUser
);

// B078: school admin resets a user's two-step verification or password.
const AdminResetPasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters long').max(128).optional(),
});

router.post(
  '/:id/reset-2fa',
  requireRole(UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const out = await userSecurity.resetTwoFactor(req.tenantId!, req.params.id, req.user!.sub);
      successResponse(res, out, 'Two-step verification has been turned off for this user.');
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:id/reset-password',
  requireRole(UserRole.ADMIN),
  validate({ body: AdminResetPasswordSchema }),
  async (req, res, next) => {
    try {
      const out = await userSecurity.resetPassword(req.tenantId!, req.params.id, req.user!.sub, req.body.password);
      successResponse(res, out, 'Password reset. Share the new password with the user.');
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/:id',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  UserController.deleteUser
);

export default router;
