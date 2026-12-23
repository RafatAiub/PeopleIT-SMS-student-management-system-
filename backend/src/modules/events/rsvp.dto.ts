import { z } from 'zod';

// event-rsvp. A student account's answer is the family's answer, so the
// headcount is adults + children (parents usually sign in as the student).
export const RsvpAnswerEnum = z.enum(['GOING', 'MAYBE', 'NOT_GOING']);

export const RsvpDto = z
  .object({
    answer: RsvpAnswerEnum,
    adults: z.number().int().min(0).max(20).default(1),
    children: z.number().int().min(0).max(20).default(0),
  })
  .superRefine((d, ctx) => {
    if (d.answer !== 'NOT_GOING' && d.adults + d.children < 1) {
      ctx.addIssue({ code: 'custom', message: 'Add at least one person', path: ['adults'] });
    }
  });

export const SlotParamDto = z.object({
  id: z.string().min(1),
  slotId: z.string().min(1),
});

export type RsvpDtoType = z.infer<typeof RsvpDto>;
