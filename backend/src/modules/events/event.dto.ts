import { z } from 'zod';
import { isOwnFileUrl } from '../../utils/url';

export const EventTypeEnum = z.enum(['SINGLE', 'MULTIPLE']);
export const EventCategoryEnum = z.enum([
  'ACADEMIC',
  'SPORTS',
  'CULTURAL',
  'CELEBRATION',
  'EXAM',
  'MEETING',
  'TRIP',
  'COMPETITION',
  'OTHER',
]);
export const EventAudienceEnum = z.enum(['STUDENTS', 'GUARDIANS', 'TEACHERS', 'STAFF']);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM format');

// Compressed client-side (see frontend utils/imageCompressor) — ~1MB of
// base64 is far above what an 800px JPEG needs, and keeps rows bounded.
const imageDataUrl = z
  .string()
  .max(1_400_000, 'Image is too large. Use a smaller picture')
  .refine(
    (v) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || isOwnFileUrl(v), // T16: or an uploaded file
    'Image must be a PNG, JPEG or WebP picture',
  );

// event-rsvp: a volunteer slot as sent by the event form. id = existing slot.
export const VolunteerSlotDto = z.object({
  id: z.string().min(1).optional(),
  title: z.string().trim().min(1).max(100),
  needed: z.number().int().min(1).max(1000),
});

const EventFields = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).nullable().optional(),
  academicYearId: z.string().min(1),
  category: EventCategoryEnum.default('OTHER'),
  type: EventTypeEnum.default('SINGLE'),
  startDate: isoDate,
  endDate: isoDate.nullable().optional(),
  // B006: the form sends null for an all-day event.
  startTime: time.nullable().optional(),
  endTime: time.nullable().optional(),
  venue: z.string().trim().max(150).nullable().optional(),
  audience: z.array(EventAudienceEnum).min(1, 'Choose at least one audience'),
  imageUrl: imageDataUrl.nullable().optional(),
  // event-rsvp. Left out on update = unchanged (older clients).
  rsvpEnabled: z.boolean().optional(),
  rsvpDeadline: z.string().datetime({ offset: true }).nullable().optional(),
  capacity: z.number().int().min(1).max(100_000).nullable().optional(),
  volunteerSlots: z.array(VolunteerSlotDto).max(30).optional(),
});

interface RangeFields {
  type?: 'SINGLE' | 'MULTIPLE';
  startDate?: string;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}

function checkRange(d: RangeFields, ctx: z.RefinementCtx) {
  if (d.type === 'MULTIPLE') {
    if (!d.endDate) {
      ctx.addIssue({ code: 'custom', message: 'End date is required for a multi-day event', path: ['endDate'] });
    } else if (d.startDate && d.endDate <= d.startDate) {
      ctx.addIssue({ code: 'custom', message: 'End date must be after the start date', path: ['endDate'] });
    }
  }
  if (d.endTime && !d.startTime) {
    ctx.addIssue({ code: 'custom', message: 'Add a start time too', path: ['startTime'] });
  }
  if (d.startTime && d.endTime && d.endTime <= d.startTime) {
    ctx.addIssue({ code: 'custom', message: 'End time must be after the start time', path: ['endTime'] });
  }
}

export const CreateEventDto = EventFields.extend({
  // Send an in-app notification to everyone in the audience.
  notify: z.boolean().default(true),
}).superRefine(checkRange);

// Updates send the full event (the edit form always has every field), so the
// same cross-field rules apply.
export const UpdateEventDto = EventFields.extend({
  description: z.string().trim().max(2000).nullable().optional(),
  venue: z.string().trim().max(150).nullable().optional(),
  startTime: time.nullable().optional(),
  endTime: time.nullable().optional(),
}).superRefine(checkRange);

export const EventQueryDto = z.object({
  academicYearId: z.string().optional(),
  category: EventCategoryEnum.optional(),
  when: z.enum(['upcoming', 'past', 'all']).default('all'),
});

export const UpcomingEventQueryDto = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

export const EventIdParamDto = z.object({
  id: z.string().min(1),
});

export type CreateEventDtoType = z.infer<typeof CreateEventDto>;
export type UpdateEventDtoType = z.infer<typeof UpdateEventDto>;
export type EventQueryDtoType = z.infer<typeof EventQueryDto>;
