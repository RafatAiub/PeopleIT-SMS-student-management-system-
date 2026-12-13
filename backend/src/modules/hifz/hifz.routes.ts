import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireModule } from '../../middleware/requireModule.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import * as c from './hifz.controller';
import {
  AddStudentsDto,
  CreateHalaqaDto,
  DailyQueryDto,
  HalaqaQueryDto,
  IdParamDto,
  MeQueryDto,
  MonthlyQueryDto,
  SaveDailyDto,
  SetParaDto,
  StudentParamDto,
  StudentParaParamDto,
  UpdateEnrollmentDto,
  UpdateHalaqaDto,
  UpdateSettingsDto,
} from './hifz.dto';

// =============================================================================
// Hifz tracker (T15) — /api/v1/hifz
// Every route: authenticate → setTenant → requireTenant →
// requireModule('islamic.hifz') → auditLog → rights('hifz') (T6 grid).
//   ADMIN     (+ SUPER_ADMIN in a support session): everything, incl. settings,
//             deleting halaqas / enrollments.
//   STAFF     (ADMIN, MANAGEMENT, TEACHER): read, record lessons, manage
//             halaqa rosters. Teachers are limited to their own halaqas in the
//             service.
//   /me       STUDENT and GUARDIAN only (a guardian only for linked children).
// =============================================================================

export const hifzRouter = Router();
hifzRouter.use(
  authenticate,
  setTenant,
  requireTenant,
  requireModule('islamic.hifz'),
  auditLog,
  rights('hifz', {
    skip: [{ path: /^\/me(\/|$)/ }],
    rules: [{ method: 'GET', path: /\.csv$/, action: 'export' }],
  }),
);

const ADMIN = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);
const STAFF = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.TEACHER);
const ENTRY_DELETE = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER);
const FAMILY = requireRole(UserRole.STUDENT, UserRole.GUARDIAN);
const id = validate({ params: IdParamDto });

// Student / guardian
hifzRouter.get('/me', FAMILY, validate({ query: MeQueryDto }), c.me);

// Reference + settings
// B009: the surah/para list is static reference data; "My Hifz" needs it too.
hifzRouter.get('/quran', requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.TEACHER, UserRole.STUDENT, UserRole.GUARDIAN), c.quran);
hifzRouter.get('/settings', STAFF, c.getSettings);
hifzRouter.put('/settings', ADMIN, validate({ body: UpdateSettingsDto }), c.updateSettings);

// Halaqas
hifzRouter.get('/halaqas', STAFF, validate({ query: HalaqaQueryDto }), c.listHalaqas);
hifzRouter.post('/halaqas', STAFF, validate({ body: CreateHalaqaDto }), c.createHalaqa);
hifzRouter.patch('/halaqas/:id', STAFF, id, validate({ body: UpdateHalaqaDto }), c.updateHalaqa);
hifzRouter.delete('/halaqas/:id', ADMIN, id, c.deleteHalaqa);
hifzRouter.get('/halaqas/:id/students', STAFF, id, c.listHalaqaStudents);
hifzRouter.post('/halaqas/:id/students', STAFF, id, validate({ body: AddStudentsDto }), c.addStudents);

// Enrollments
hifzRouter.patch('/enrollments/:id', STAFF, id, validate({ body: UpdateEnrollmentDto }), c.updateEnrollment);
hifzRouter.delete('/enrollments/:id', ADMIN, id, c.deleteEnrollment);

// Daily lessons
hifzRouter.get('/daily', STAFF, validate({ query: DailyQueryDto }), c.getDaily);
hifzRouter.put('/daily', STAFF, validate({ body: SaveDailyDto }), c.saveDaily);
hifzRouter.delete('/entries/:id', ENTRY_DELETE, id, c.deleteEntry);

// Progress
hifzRouter.get('/students/:studentId/progress', STAFF, validate({ params: StudentParamDto }), c.studentProgress);
hifzRouter.put(
  '/students/:studentId/paras/:para',
  STAFF,
  validate({ params: StudentParaParamDto, body: SetParaDto }),
  c.setPara,
);

// Reports
hifzRouter.get('/reports/monthly', STAFF, validate({ query: MonthlyQueryDto }), c.monthlyReport);
hifzRouter.get('/reports/monthly.csv', STAFF, validate({ query: MonthlyQueryDto }), c.monthlyCsv);

export default hifzRouter;
