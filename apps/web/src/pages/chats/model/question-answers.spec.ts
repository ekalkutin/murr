import { describe, expect, it } from 'vitest';

import {
  questionAnswersSchema,
  type QuestionDto,
} from '@murr/contracts/daemon/chats';

import { readAnswers } from './question-answers';

const question = (id: string, multiSelect: boolean): QuestionDto => ({
  id,
  header: null,
  text: id,
  options: [
    { label: 'A', description: null },
    { label: 'B', description: null },
  ],
  multiSelect,
  allowsOwnAnswer: true,
});
const QUESTIONS = [question('one', false), question('many', true)];

const form = (...entries: [string, string][]) => {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
};

describe('readAnswers', () => {
  it('leaves out questions without an answer', () => {
    const answers = readAnswers(
      QUESTIONS,
      form(['one', ''], ['many', 'A'], ['many', 'B'], ['many', ' own ']),
    );
    expect(answers).toEqual([
      { questionId: 'many', selected: ['A', 'B'], text: 'own' },
    ]);
    expect(questionAnswersSchema.safeParse(answers).success).toBe(true);
  });

  it('prefers an own text to an option when only one fits', () => {
    expect(readAnswers(QUESTIONS, form(['one', 'A'], ['one', 'own']))).toEqual([
      { questionId: 'one', selected: [], text: 'own' },
    ]);
  });

  it('is null when everything is skipped', () => {
    expect(readAnswers(QUESTIONS, form(['one', '  ']))).toBeNull();
  });
});
