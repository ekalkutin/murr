import { MessageCircleQuestionMarkIcon } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

import {
  ChatsLimits,
  QuestionFormStatus,
  type QuestionAnswerDto,
  type QuestionFormDto,
} from '@murr/contracts/daemon/chats';
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from '@murr/ui/primitives/questionnaire';

import { useMessages } from '../../../shared/i18n';
import { useAnswersDraft } from '../model/answers-draft';
import { readAnswers } from '../model/question-answers';

import { RequestCard, RequestRecord } from './request-card';

type Props = {
  form: QuestionFormDto;
  /** Where the device keeps the answers until they are sent. */
  draftName: string;
  isDisabled: boolean;
  /** `null` skips all the questions. */
  onAnswer: (answers: QuestionAnswerDto[] | null) => void;
};

const QUIET_BUTTON = 'rounded-full text-muted-foreground';

export const QuestionCard: React.FC<Props> = (props) => {
  const { form, draftName, isDisabled, onAnswer } = props;
  const { questions } = form;
  const t = useMessages('chats');
  const { restored, save, drop } = useAnswersDraft(draftName, form);
  const [openId, setOpenId] = useState(restored.openId);
  const formRef = useRef<HTMLFormElement>(null);

  if (form.status === QuestionFormStatus.Answered)
    return (
      <RequestRecord
        icon={MessageCircleQuestionMarkIcon}
        title={t('answersTitle')}
      >
        <dl>
          {questions.map(({ id, text }) => {
            const answer = form.answers.find(
              ({ questionId }) => questionId === id,
            );
            const values = answer
              ? [...answer.selected, answer.text].filter(Boolean)
              : [t('noAnswer')];

            return (
              <div key={id} className='mt-1.5'>
                <dt>{text}</dt>
                <dd className='wrap-anywhere text-foreground'>
                  {values.join(', ')}
                </dd>
              </div>
            );
          })}
        </dl>
      </RequestRecord>
    );

  if (form.status !== QuestionFormStatus.Pending)
    return (
      <RequestRecord
        icon={MessageCircleQuestionMarkIcon}
        title={t(
          form.status === QuestionFormStatus.Skipped
            ? 'questionsSkipped'
            : 'questionsExpired',
        )}
      />
    );

  const read = () => readAnswers(questions, new FormData(formRef.current!));
  const open = (questionId: string) => {
    setOpenId(questionId);
    save(questionId, read());
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    onAnswer(read());
    drop();
  };
  const restoredAnswer = (questionId: string) =>
    restored.answers.find((answer) => answer.questionId === questionId);

  return (
    <RequestCard icon={MessageCircleQuestionMarkIcon}>
      <Questionnaire
        ref={formRef}
        item={openId}
        onItemChange={open}
        onChange={() => save(openId, read())}
        items={questions.map(({ id, options }) => ({
          name: id,
          choices: options.map(({ label }) => ({ value: label })),
        }))}
        shortcuts='numbers'
        onSubmit={submit}
        inert={isDisabled}
        className='gap-3'
      >
        {questions.map((question, index) => (
          <QuestionnaireItem
            key={question.id}
            name={question.id}
            multiple={question.multiSelect}
            className='gap-2.5'
          >
            <QuestionnaireTitle className='mb-0! text-sm/5 font-semibold'>
              {question.text}
              {questions.length > 1 && (
                <span className='block text-[13px]/5 font-normal text-muted-foreground'>
                  {t('questionProgress', {
                    current: index + 1,
                    total: questions.length,
                  })}
                </span>
              )}
            </QuestionnaireTitle>
            {question.options.length > 0 && (
              <QuestionnaireChoices className='-mx-2 gap-0.5'>
                {question.options.map(({ label, description }) => (
                  <QuestionnaireChoice
                    key={label}
                    value={label}
                    defaultChecked={restoredAnswer(
                      question.id,
                    )?.selected.includes(label)}
                    className='min-h-9 rounded-md border-transparent! bg-transparent! px-2 py-2 hover:bg-accent! data-checked:bg-accent! pointer-coarse:min-h-11 [&_[data-slot=questionnaire-choice-indicator]]:border-dim-foreground'
                  >
                    {label}
                    {description && (
                      <QuestionnaireChoiceDescription className='text-[13px]/4.5'>
                        {description}
                      </QuestionnaireChoiceDescription>
                    )}
                  </QuestionnaireChoice>
                ))}
              </QuestionnaireChoices>
            )}
            {question.allowsOwnAnswer && (
              <QuestionnaireInput
                aria-label={t('ownAnswer')}
                placeholder={t('ownAnswer')}
                maxLength={ChatsLimits.answerMaxLength}
                defaultValue={restoredAnswer(question.id)?.text ?? undefined}
              />
            )}
          </QuestionnaireItem>
        ))}
        <QuestionnaireActions>
          <QuestionnairePrevious variant='ghost' className={QUIET_BUTTON}>
            {t('previous')}
          </QuestionnairePrevious>
          <QuestionnaireSkip variant='ghost' className={QUIET_BUTTON}>
            {t('skip')}
          </QuestionnaireSkip>
          <QuestionnaireNext className='rounded-full px-3'>
            {t('next')}
          </QuestionnaireNext>
          <QuestionnaireSubmit className='rounded-full px-3'>
            {t('answer')}
          </QuestionnaireSubmit>
        </QuestionnaireActions>
      </Questionnaire>
    </RequestCard>
  );
};
