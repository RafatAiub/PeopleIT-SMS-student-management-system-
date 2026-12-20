import { z } from 'zod';
import { ONBOARDING_STEP_KEYS } from './onboarding.logic';
import { QUICK_START_TEMPLATE_KEYS } from './quickStart.templates';

const stepKey = z.string().refine((k) => ONBOARDING_STEP_KEYS.includes(k), 'Unknown onboarding step');

export const UpdateOnboardingDto = z
  .object({
    dismissed: z.boolean().optional(),
    skip: stepKey.optional(),
    unskip: stepKey.optional(),
  })
  .refine((d) => d.dismissed !== undefined || d.skip !== undefined || d.unskip !== undefined, {
    message: 'Nothing to update',
  });

export type UpdateOnboardingDtoType = z.infer<typeof UpdateOnboardingDto>;

// B044: opt-in starter data from the setup wizard. Every part is optional;
// omitted classes/sections use the defaults, `classes: []` creates none.
export const StarterDataDto = z.object({
  classes: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  sections: z.array(z.string().trim().min(1).max(20)).max(12).optional(),
  sessionYear: z
    .object({
      label: z.string().trim().min(1).max(40),
      startDate: z.coerce.date(),
      endDate: z.coerce.date(),
    })
    .optional(),
  standardExams: z.boolean().optional(),
});

export type StarterDataDtoType = z.infer<typeof StarterDataDto>;

// Day 1: ready template by institution type. Idempotent; amounts default to 0.
export const QuickStartDto = z.object({
  template: z.enum(QUICK_START_TEMPLATE_KEYS),
  tuitionAmount: z.coerce.number().min(0).max(10_000_000).optional(),
});

export type QuickStartDtoType = z.infer<typeof QuickStartDto>;
