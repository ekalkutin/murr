import React, { useId } from 'react';

import { SkillLimits } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';
import { Spinner } from '@murr/ui/primitives/spinner';

import { useMessages } from '../../../shared/i18n';

import type { NewSkillProps } from './new-skill';
import { SplitViewPane } from './split-view-pane';
import { useSkillReason } from './use-skill-reason';

export const NewSkillLink: React.FC<NewSkillProps> = (props) => {
  const { newSkill, isOnline, linkNotice } = props;
  const { link, isPending, failure } = newSkill;
  const t = useMessages('agentSkills');
  const reasonOf = useSkillReason();
  const formId = useId();
  const inputId = useId();
  const hintId = useId();

  const renderHint = () => {
    if (failure)
      return <FieldError id={hintId}>{reasonOf(failure)}</FieldError>;
    if (isPending)
      return (
        <FieldDescription
          id={hintId}
          role='status'
          className='flex items-center gap-2'
        >
          <Spinner aria-hidden role={undefined} className='shrink-0' />
          {t('finding')}
        </FieldDescription>
      );
    return <FieldDescription id={hintId}>{t('linkHint')}</FieldDescription>;
  };

  return (
    <SplitViewPane
      title={t('newSkill')}
      backLabel={t('backToSkills')}
      onBack={newSkill.close}
      linkNotice={linkNotice}
      footer={
        <React.Fragment>
          <Button
            variant='ghost'
            size='sm'
            onClick={isPending ? newSkill.cancel : newSkill.close}
          >
            {t('cancel')}
          </Button>
          <Button
            type='submit'
            form={formId}
            size='sm'
            disabled={!isOnline || isPending || !link.trim()}
          >
            {t('find')}
          </Button>
        </React.Fragment>
      }
    >
      <form
        id={formId}
        className='max-w-xl'
        onSubmit={(event) => {
          event.preventDefault();
          if (isOnline && !isPending && link.trim()) void newSkill.find();
        }}
      >
        <Field data-invalid={failure ? true : undefined}>
          <FieldLabel htmlFor={inputId}>{t('link')}</FieldLabel>
          <Input
            id={inputId}
            autoFocus
            inputMode='url'
            autoCapitalize='none'
            autoComplete='off'
            spellCheck={false}
            className='h-9 pointer-coarse:h-11'
            placeholder='https://github.com/…'
            maxLength={SkillLimits.linkMaxLength}
            value={link}
            readOnly={isPending}
            aria-invalid={failure ? true : undefined}
            aria-describedby={hintId}
            onChange={(event) => newSkill.setLink(event.target.value)}
          />
          {renderHint()}
        </Field>
      </form>
    </SplitViewPane>
  );
};
