import { z } from 'zod';
import { incidentTypes } from '@/domain/tactical';

export const aiScenarioRequest = z.object({
  model: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,99}$/),
  language: z.enum(['es', 'en']),
  type: z.enum(incidentTypes),
  site: z.string().trim().max(150),
  brief: z.string().trim().min(12).max(650),
  rounds: z.number().int().min(2).max(5),
});

export const aiDraft = z.object({
  title: z.string().trim().min(1).max(100),
  context: z.string().trim().min(1).max(1000),
  objective: z.string().trim().min(1).max(400),
  resources: z.string().trim().min(1).max(700),
  roles: z.string().trim().min(1).max(500),
  constraints: z.string().trim().min(1).max(500),
  events: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(90),
        detail: z.string().trim().min(1).max(650),
      }),
    )
    .min(2)
    .max(5),
});

export const aiScenarioResult = z.object({
  draft: aiDraft,
  usage: z
    .object({
      input_tokens: z.number().int().nonnegative(),
      output_tokens: z.number().int().nonnegative(),
    })
    .nullable(),
});

export type AiScenarioResult = z.infer<typeof aiScenarioResult>;
