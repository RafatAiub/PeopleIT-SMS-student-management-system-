import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireModule } from '../../middleware/requireModule.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import * as c from './appointments.controller';
import {
  BookingQueryDto,
  CancelDto,
  CreateAvailabilityDto,
  CreateBookingDto,
  CreateExceptionDto,
  CreatePtmDto,
  DecisionDto,
  ExceptionQueryDto,
  IdParamDto,
  NotesDto,
  OutcomeDto,
  RescheduleDto,
  SlotQueryDto,
  StudentParamDto,
  TeacherQueryDto,
  UpdateAvailabilityDto,
  UpdatePtmDto,
  UpdateSettingsDto,
} from './appointments.dto';

// =============================================================================
// Parent–teacher appointments (T9) — /api/v1/appointments
// Every route: authenticate → setTenant → requireTenant →
// requireModule('appointments') → auditLog (every write is audit-logged).
//   MANAGE (ADMIN, MANAGEMENT, SUPER_ADMIN in a support session): settings,
//          PTM days, any teacher's availability, every booking.
//   STAFF  (MANAGE + TEACHER): own availability/days off/bookings.
//   FAMILY (GUARDIAN, STUDENT): book/cancel/reschedule — school settings and
//          child ownership are checked in the service.
// =============================================================================

export const appointmentsRouter = Router();
appointmentsRouter.use(authenticate, setTenant, requireTenant, requireModule('appointments'), auditLog);

const MANAGE = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT);
const STAFF = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.TEACHER);
const FAMILY = requireRole(UserRole.GUARDIAN, UserRole.STUDENT);
const ANY = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.TEACHER, UserRole.GUARDIAN, UserRole.STUDENT);
const id = validate({ params: IdParamDto });

// Settings
appointmentsRouter.get('/settings', STAFF, c.getSettings);
appointmentsRouter.put('/settings', MANAGE, validate({ body: UpdateSettingsDto }), c.updateSettings);

// Teachers
appointmentsRouter.get('/teachers', STAFF, c.listTeachers);
appointmentsRouter.get('/my-teachers', FAMILY, c.myTeachers);

// Weekly availability
appointmentsRouter.get('/availability', STAFF, validate({ query: TeacherQueryDto }), c.listAvailability);
appointmentsRouter.post('/availability', STAFF, validate({ body: CreateAvailabilityDto }), c.createAvailability);
appointmentsRouter.put('/availability/:id', STAFF, id, validate({ body: UpdateAvailabilityDto }), c.updateAvailability);
appointmentsRouter.delete('/availability/:id', STAFF, id, c.deleteAvailability);

// Days off
appointmentsRouter.get('/exceptions', STAFF, validate({ query: ExceptionQueryDto }), c.listExceptions);
appointmentsRouter.post('/exceptions', STAFF, validate({ body: CreateExceptionDto }), c.createException);
appointmentsRouter.delete('/exceptions/:id', STAFF, id, c.deleteException);

// PTM days (school-wide)
appointmentsRouter.get('/ptm', STAFF, c.listPtm);
appointmentsRouter.post('/ptm', MANAGE, validate({ body: CreatePtmDto }), c.createPtm);
appointmentsRouter.put('/ptm/:id', MANAGE, id, validate({ body: UpdatePtmDto }), c.updatePtm);
appointmentsRouter.delete('/ptm/:id', MANAGE, id, c.deletePtm);

// Slots + bookings
appointmentsRouter.get('/slots', ANY, validate({ query: SlotQueryDto }), c.listSlots);
appointmentsRouter.post('/bookings', FAMILY, validate({ body: CreateBookingDto }), c.createBooking);
appointmentsRouter.get('/bookings', STAFF, validate({ query: BookingQueryDto }), c.listBookings);
appointmentsRouter.get('/bookings/mine', FAMILY, c.myBookings);
appointmentsRouter.post('/bookings/:id/cancel', ANY, id, validate({ body: CancelDto }), c.cancelBooking);
appointmentsRouter.post('/bookings/:id/reschedule', ANY, id, validate({ body: RescheduleDto }), c.rescheduleBooking);
appointmentsRouter.post('/bookings/:id/decision', STAFF, id, validate({ body: DecisionDto }), c.decideBooking);
appointmentsRouter.post('/bookings/:id/outcome', STAFF, id, validate({ body: OutcomeDto }), c.recordOutcome);
appointmentsRouter.put('/bookings/:id/notes', STAFF, id, validate({ body: NotesDto }), c.saveNotes);
appointmentsRouter.get('/bookings/:id/ics', ANY, id, c.downloadIcs);

// Student profile → meeting history (staff)
appointmentsRouter.get('/students/:studentId/history', STAFF, validate({ params: StudentParamDto }), c.studentHistory);

export default appointmentsRouter;
