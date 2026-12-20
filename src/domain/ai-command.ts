import { z } from 'zod';

export const commandTurnRequest = z
  .object({
    mode: z.enum(['brief', 'response']),
    model: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,99}$/),
    language: z.enum(['es', 'en']),
    stage: z.string().max(250),
    question: z.string().max(450),
    dilemma: z.string().max(650),
    observed: z.object({
      at: z.iso.datetime(),
      newDetections: z.number().int().nonnegative(),
      cumulative: z.number().int().nonnegative(),
      teams: z.number().int().nonnegative(),
      logistics: z.number().int().nonnegative(),
      analysts: z.number().int().nonnegative(),
    }),
    choices: z
      .array(
        z.object({
          id: z.string().max(80),
          title: z.string().max(180),
          resources: z.string().max(160),
        }),
      )
      .min(1)
      .max(5),
    answer: z.string().trim().max(500),
  })
  .refine(({ mode, answer }) => mode === 'brief' || answer.length > 0);

export const commandTurnResult = z.object({
  message: z.string().trim().min(1).max(1100),
  choiceId: z.string().max(80).nullable(),
});
export type CommandTurnResult = z.infer<typeof commandTurnResult>;
