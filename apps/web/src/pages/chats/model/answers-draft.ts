import { useState } from 'react';
import { z } from 'zod';

import {
  questionAnswerSchema,
  type QuestionAnswerDto,
  type QuestionFormDto,
} from '@murr/contracts/daemon/chats';

import { useDraft } from './chat-drafts';

const draftSchema = z.object({
  formId: z.string(),
  openId: z.string(),
  answers: z.array(questionAnswerSchema),
});

type AnswersDraft = Omit<z.infer<typeof draftSchema>, 'formId'>;

const parseDraft = (
  draft: string | null,
  { id, questions }: QuestionFormDto,
): AnswersDraft => {
  const empty = { openId: questions[0]!.id, answers: [] };
  try {
    const { formId, openId, answers } = draftSchema.parse(
      JSON.parse(draft ?? 'null'),
    );
    const isOpenKnown = questions.some((question) => question.id === openId);
    return formId === id && isOpenKnown ? { openId, answers } : empty;
  } catch {
    return empty;
  }
};

type Result = {
  /** What was there when the form appeared. */
  restored: AnswersDraft;
  save: (openId: string, answers: QuestionAnswerDto[] | null) => void;
  drop: () => void;
};

/** Keeps the answers while the user looks at another chat or reloads the page. */
export const useAnswersDraft = (
  name: string,
  form: QuestionFormDto,
): Result => {
  const [draft, setDraft] = useDraft(name);
  const [restored] = useState(() => parseDraft(draft, form));

  return {
    restored,
    save: (openId, answers) =>
      setDraft(
        JSON.stringify({ formId: form.id, openId, answers: answers ?? [] }),
      ),
    drop: () => setDraft(null),
  };
};
