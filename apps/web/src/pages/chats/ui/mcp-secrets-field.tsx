import { PlusIcon, XIcon } from 'lucide-react';
import type React from 'react';
import { useId } from 'react';
import { useFieldArray, type UseFormReturn } from 'react-hook-form';

import { McpLimits } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';
import { FieldDescription, FieldError } from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';

import { useMessages } from '../../../shared/i18n';
import type {
  McpSecretsField as FieldName,
  McpDraft,
  McpDraftProblem,
} from '../model/mcp-draft';

type Props = {
  form: UseFormReturn<McpDraft>;
  name: FieldName;
  title: string;
  hint?: string;
  addLabel: string;
  /** What a new row starts with. */
  firstName?: string;
  namePlaceholder: string;
  valuePlaceholder?: string;
  areSavedKept: boolean;
};

export const McpSecretsField: React.FC<Props> = (props) => {
  const { form, name, title, hint, addLabel, firstName = '' } = props;
  const { namePlaceholder, valuePlaceholder, areSavedKept } = props;
  const { control, register, formState } = form;
  const t = useMessages('agentMcp');
  const id = useId();
  const { fields, append, remove } = useFieldArray({ control, name });
  const errors = formState.errors[name];
  const common = errors?.root ?? (errors as { message?: string } | undefined);

  return (
    <div
      role='group'
      aria-labelledby={`${id}-title`}
      aria-describedby={hint && `${id}-hint`}
      className='grid gap-2'
    >
      <p
        id={`${id}-title`}
        className='text-[13px]/4.5 font-medium text-description'
      >
        {title}
      </p>
      {fields.map((field, index) => {
        const error = errors?.[index];
        const problem = (error?.name ?? error?.value)?.message;
        const errorId = `${id}-${index}-error`;

        return (
          <div key={field.id} className='grid gap-1.5'>
            <div className='grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-1.5'>
              <Input
                className='murr-field h-9 font-mono pointer-coarse:h-11'
                autoCapitalize='none'
                autoComplete='off'
                spellCheck={false}
                readOnly={field.isSaved}
                maxLength={McpLimits.secretNameMaxLength}
                placeholder={namePlaceholder}
                aria-label={`${title}: ${t('keyName')}`}
                aria-invalid={!!error?.name || undefined}
                aria-describedby={problem && errorId}
                {...register(`${name}.${index}.name`)}
              />
              <Input
                type='password'
                className='murr-field h-9 font-mono pointer-coarse:h-11'
                autoComplete='off'
                maxLength={McpLimits.secretMaxLength}
                placeholder={
                  field.isSaved && areSavedKept
                    ? t('keySaved')
                    : (valuePlaceholder ?? t('keyValue'))
                }
                aria-label={`${title}: ${t('keyValue')}`}
                aria-invalid={!!error?.value || undefined}
                aria-describedby={problem && errorId}
                {...register(`${name}.${index}.value`)}
              />
              <Button
                variant='ghost'
                size='icon-sm'
                className='text-muted-foreground pointer-coarse:size-9'
                aria-label={t('removeKey', { name: field.name || title })}
                onClick={() => remove(index)}
              >
                <XIcon />
              </Button>
            </div>
            {problem && (
              <FieldError id={errorId}>
                {t(problem as McpDraftProblem)}
              </FieldError>
            )}
          </div>
        );
      })}
      {common?.message && (
        <FieldError>{t(common.message as McpDraftProblem)}</FieldError>
      )}
      <Button
        variant='secondary'
        size='sm'
        className='justify-self-start pointer-coarse:h-9'
        disabled={fields.length >= McpLimits.secretsMaxCount}
        onClick={() =>
          append({
            name: fields.length ? '' : firstName,
            value: '',
            isSaved: false,
          })
        }
      >
        <PlusIcon data-icon='inline-start' />
        {addLabel}
      </Button>
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </div>
  );
};
