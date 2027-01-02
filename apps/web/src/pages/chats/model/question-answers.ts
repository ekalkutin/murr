import type {
  QuestionAnswerDto,
  QuestionDto,
} from '@murr/contracts/daemon/chats';

/** Questions without an answer are left out, `null` if there are no answers at all. */
export const readAnswers = (
  questions: QuestionDto[],
  form: FormData,
): QuestionAnswerDto[] | null => {
  const answers = questions.flatMap(({ id, options, multiSelect }) => {
    const labels = new Set(options.map(({ label }) => label));
    const values = form
      .getAll(id)
      .filter((value) => typeof value === 'string')
      .map((value) => value.trim())
      .filter(Boolean);
    const text = values.find((value) => !labels.has(value)) ?? null;
    const selected = values.filter((value) => labels.has(value));
    if (!selected.length && !text) return [];
    return !multiSelect && text
      ? [{ questionId: id, selected: [], text }]
      : [{ questionId: id, selected, text }];
  });
  return answers.length ? answers : null;
};
