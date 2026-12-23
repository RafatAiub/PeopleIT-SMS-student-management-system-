import { Request, Response, NextFunction } from 'express';
import * as eventService from './event.service';
import { successResponse } from '../../utils/response';
import { withRsvpInfo } from './rsvp.service';

// event-rsvp: every event goes out with the viewer's answer, the GOING
// headcount and the volunteer slots.
async function decorate<T extends Parameters<typeof withRsvpInfo>[2][number]>(req: Request, events: T[]) {
  return withRsvpInfo(req.tenantId!, req.user!.sub, events);
}

export async function listEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await eventService.listEvents(req.tenantId!, req.user!.role, req.query as any);
    successResponse(res, { ...result, events: await decorate(req, result.events) });
  } catch (error) {
    next(error);
  }
}

export async function listUpcomingEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const events = await eventService.listUpcomingEvents(req.tenantId!, req.user!.role, Number(req.query.limit));
    successResponse(res, await decorate(req, events));
  } catch (error) {
    next(error);
  }
}

export async function getEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const event = await eventService.getEvent(req.tenantId!, req.user!.role, req.params.id);
    successResponse(res, (await decorate(req, [event]))[0]);
  } catch (error) {
    next(error);
  }
}

export async function createEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const event = await eventService.createEvent(req.tenantId!, req.user!.sub, req.body);
    successResponse(res, (await decorate(req, [event]))[0], 'Event created successfully', 201);
  } catch (error) {
    next(error);
  }
}

export async function updateEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const event = await eventService.updateEvent(req.tenantId!, req.params.id, req.body);
    successResponse(res, (await decorate(req, [event]))[0], 'Event updated successfully');
  } catch (error) {
    next(error);
  }
}

export async function deleteEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const trash = await eventService.deleteEvent(req.tenantId!, req.params.id, { userId: req.user?.sub, role: req.user?.role });
    successResponse(res, { trash }, 'Event moved to trash');
  } catch (error) {
    next(error);
  }
}
