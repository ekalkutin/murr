import { z } from 'zod';

import { ChatsLimits } from '../validation.ts';

export const QuestionFormStatus = {
  /**
   * Waits for an answer as long as it takes. Does not mean that the run is
   * `waiting`: an agent may go on working, and the form may outlive its run.
   */
  Pending: 'pending',
  Answered: 'answered',
  /** By the user: with `answer-questions` or by writing a message instead. */
  Skipped: 'skipped',
  /** The agent is not there to get an answer: it was stopped or has failed. */
  Expired: 'expired',
} as const;
export type QuestionFormStatus =
  (typeof QuestionFormStatus)[keyof typeof QuestionFormStatus];

const isUnique = (values: readonly string[]): boolean =>
  new Set(values).size === values.length;

export const questionSchema = z
  .object({
    /** Unique within the form. */
    id: z.string().min(1),
    header: z.string().nullable(),
    text: z.string().min(1),
    /** Empty when only an own answer fits. An answer names them by `label`. */
    options: z
      .array(
        z.object({
          label: z.string().min(1),
          description: z.string().nullable(),
        }),
      )
      .refine((options) => isUnique(options.map(({ label }) => label))),
    multiSelect: z.boolean(),
    allowsOwnAnswer: z.boolean(),
  })
  .refine(
    ({ options, allowsOwnAnswer }) => options.length > 0 || allowsOwnAnswer,
  );
export type QuestionDto = z.infer<typeof questionSchema>;

export const questionsSchema = z
  .array(questionSchema)
  .min(1)
  .refine((questions) => isUnique(questions.map(({ id }) => id)));

/** Without `multiSelect` it is either one option or an own text. */
export const questionAnswerSchema = z
  .object({
    questionId: z.string().min(1),
    /** Labels of the chosen options. */
    selected: z.array(z.string().min(1)).refine(isUnique),
    text: z
      .string()
      .max(ChatsLimits.answerMaxLength)
      .refine((text) => text.trim() !== '')
      .nullable(),
  })
  .refine(({ selected, text }) => selected.length > 0 || text !== null);
export type QuestionAnswerDto = z.infer<typeof questionAnswerSchema>;

/** Questions may be left without an answer, but not all of them. */
export const questionAnswersSchema = z
  .array(questionAnswerSchema)
  .min(1)
  .refine((answers) => isUnique(answers.map(({ questionId }) => questionId)));
