import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware'; // P6 (B8)
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { UserRole } from '@prisma/client';
import { CreateEventDto, UpdateEventDto, EventQueryDto, UpcomingEventQueryDto, EventIdParamDto } from './event.dto';
import * as eventController from './event.controller';
import * as rsvpController from './rsvp.controller';
import { RsvpDto, SlotParamDto } from './rsvp.dto';

const router = Router();

// event-rsvp: answering (RSVP, volunteer sign-up) only needs to see events;
// the staff list, CSV and reminder are managing, so they need "edit".
router.use(
  authenticate,
  setTenant,
  requireTenant,
  auditLog,
  rights('events', {
    rules: [
      { method: 'PUT', path: /^\/[^/]+\/rsvp$/, action: 'view' },
      { path: /^\/[^/]+\/slots\/[^/]+\/signup$/, action: 'view' },
      { method: 'GET', path: /^\/[^/]+\/rsvps(\.csv)?$/, action: 'edit' },
      { method: 'POST', path: /^\/[^/]+\/rsvp-reminder$/, action: 'edit' },
    ],
  }),
);

const ADMIN_ONLY = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);

// Reads are open to every role; the service only returns events whose
// audience includes the caller's role (admins see all).
router.get('/', validate({ query: EventQueryDto }), eventController.listEvents);
// Mounted before /:id so "upcoming" isn't read as an event id.
router.get('/upcoming', validate({ query: UpcomingEventQueryDto }), eventController.listUpcomingEvents);
router.get('/:id/rsvps.csv', ADMIN_ONLY, validate({ params: EventIdParamDto }), rsvpController.rsvpCsv);
router.get('/:id/rsvps', ADMIN_ONLY, validate({ params: EventIdParamDto }), rsvpController.listRsvps);
router.get('/:id', validate({ params: EventIdParamDto }), eventController.getEvent);

router.post('/', ADMIN_ONLY, validate({ body: CreateEventDto }), eventController.createEvent);
router.put('/:id', ADMIN_ONLY, validate({ params: EventIdParamDto, body: UpdateEventDto }), eventController.updateEvent);
// event-rsvp: any audience member (the service checks the audience).
router.put('/:id/rsvp', validate({ params: EventIdParamDto, body: RsvpDto }), rsvpController.setRsvp);
router.post('/:id/slots/:slotId/signup', validate({ params: SlotParamDto }), rsvpController.signUp);
router.delete('/:id/slots/:slotId/signup', validate({ params: SlotParamDto }), rsvpController.cancelSignUp);
router.post('/:id/rsvp-reminder', ADMIN_ONLY, validate({ params: EventIdParamDto }), rsvpController.sendReminder);

router.delete('/:id', ADMIN_ONLY, validate({ params: EventIdParamDto }), eventController.deleteEvent);

export default router;
