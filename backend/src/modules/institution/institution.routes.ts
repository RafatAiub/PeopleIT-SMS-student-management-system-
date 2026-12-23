import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { UserRole } from '@prisma/client';
import { CreateInstitutionDto, UpdateWebsiteConfigDto, UpdateInstitutionAdminDto, SetInstitutionStatusDto, StartSupportSessionDto, AdminUserActionDto } from './institution.dto';
import * as institutionController from './institution.controller';
import { UpdateInstitutionSettingsDto, getSettingsController, updateSettingsController } from './institution.settings';
import { UpdateModulesDto, getModulesController, updateModulesController } from './modules.controller';

const router = Router();

// Public list for dropdown login
router.get('/public/list', institutionController.listPublicInstitutions);

// Create new institution and its admin (Super Admin only, no tenant set yet)
router.post(
  '/',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  validate({ body: CreateInstitutionDto }),
  institutionController.createInstitution
);

// Global metrics for Super Admin dashboard
router.get(
  '/super-admin/metrics',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  institutionController.getGlobalMetrics
);

// Paginated institutions for Super Admin data table
router.get(
  '/super-admin/paginated',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  institutionController.listPaginatedInstitutions
);

// Initiate Support Access Session
router.post(
  '/super-admin/support-session/start',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  validate({ body: StartSupportSessionDto }),
  institutionController.startSupportSession
);

// Revoke Support Access Session
router.post(
  '/super-admin/support-session/revoke',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  institutionController.revokeSupportSession
);

// Perform Security Actions on Admin User Account
router.post(
  '/super-admin/admin-actions',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  validate({ body: AdminUserActionDto }),
  institutionController.performAdminUserAction
);

// Global Audit Logs for Super Admin
router.get(
  '/super-admin/audit-logs',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  institutionController.getAuditLogs
);

// Infrastructure & System Health Metrics for Super Admin
router.get(
  '/super-admin/system-health',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  institutionController.getSystemHealth
);

// List all institutions (Super Admin only, no tenant set yet)
router.get(
  '/',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  institutionController.listInstitutions
);

// Update sub-institute admin credentials (Super Admin only, no tenant set yet)
router.put(
  '/:id/admin',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  validate({ body: UpdateInstitutionAdminDto }),
  institutionController.updateInstitutionAdmin
);

// Instantly activate/suspend an institution (Super Admin only, no tenant set yet).
router.patch(
  '/:id/status',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  validate({ body: SetInstitutionStatusDto }),
  institutionController.setInstitutionStatus
);

// Permanently delete an institution and all its data (Super Admin only, no tenant set yet)
router.delete(
  '/:id',
  authenticate,
  requireRole(UserRole.SUPER_ADMIN),
  institutionController.deleteInstitution
);

// Apply auth + tenant + audit logging to other institution routes
// T6: writes follow the settings grid; reads stay open (every role needs them).
router.use(authenticate, setTenant, auditLog, rights('settings', { methods: ['POST', 'PUT', 'PATCH', 'DELETE'] }));

const WRITE_ROLES = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);

// Read intentionally open to all authenticated roles in the tenant — the
// selected fields (name, logo, phone, email, address, theme/hero/about,
// public contact email/phone) are non-sensitive branding/contact info that
// role-specific dashboards (e.g. GuardianDashboard) legitimately read to
// display the school's name and contact details. Writes are Admin-only.
// requireTenant: a super admin with no school selected gets 400, not a 500 from findUnique(id undefined).
router.get('/website', requireTenant, institutionController.getWebsiteConfig);
router.put('/website', requireTenant, WRITE_ROLES, validate({ body: UpdateWebsiteConfigDto }), institutionController.updateWebsiteConfig);

// Locale defaults (timezone, date format, numerals, currency, language).
// Read by every role so the UI can apply them; writes are Admin-only.
router.get('/settings', getSettingsController);
router.put('/settings', WRITE_ROLES, validate({ body: UpdateInstitutionSettingsDto }), updateSettingsController);

// T0 module switches. Read by every role (the UI hides switched-off
// features); writes are Admin-only, validated against the registry and the
// school's plan (a super admin may override the plan).
router.get('/modules', getModulesController);
router.put('/modules', WRITE_ROLES, validate({ body: UpdateModulesDto }), updateModulesController);

export default router;
