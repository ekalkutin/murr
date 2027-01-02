import { zodResolver } from '@hookform/resolvers/zod';
import React, { useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import type { z } from 'zod';

import {
  AgentsErrorCode,
  AgentsLimits,
  PermissionMode,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';
import type { MachineDto } from '@murr/contracts/server/machines';
import { Button } from '@murr/ui/primitives/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';
import { Spinner } from '@murr/ui/primitives/spinner';
import { Textarea } from '@murr/ui/primitives/textarea';

import { Routes } from '../../../shared/config';
import { setApiError, useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { AgentAvatar, PageHeader, PagePanel } from '../../../shared/ui';
import { withChosenAccess } from '../lib/with-chosen-access';
import { findRuntime } from '../model/usable-runtimes';
import { useFolderDraft } from '../model/use-folder-draft';

import { AccessField } from './access-field';
import { AgentTemplates } from './agent-templates';
import { AvatarField } from './avatar-field';
import { FoldersField } from './folders-field';
import { RuntimeField } from './runtime-field';

type Props<Agent extends UpdateAgentDto> = {
  title: string;
  submitLabel: string;
  schema: z.ZodType<Agent, UpdateAgentDto>;
  defaultValues: UpdateAgentDto;
  machines: MachineDto[];
  onSubmit: (agent: Agent) => Promise<unknown>;
  isSubmitDisabled?: boolean;
  hasTemplates?: boolean;
  /** It may be working while it is being changed. */
  isExisting?: boolean;
};

const ElementId = {
  Name: 'agent-name',
  NameMessage: 'agent-name-message',
  Description: 'agent-description',
  DescriptionError: 'agent-description-error',
  Instructions: 'agent-instructions',
  InstructionsError: 'agent-instructions-error',
} as const;

export const AgentForm = <Agent extends UpdateAgentDto>(
  props: Props<Agent>,
): React.ReactNode => {
  const {
    title,
    submitLabel,
    schema,
    defaultValues,
    machines,
    onSubmit,
    isSubmitDisabled = false,
    hasTemplates = false,
    isExisting = false,
  } = props;
  const t = useMessages('agentForm');
  const errorText = useErrorText();
  const navigate = useNavigate();
  const {
    control,
    formState: { dirtyFields, errors, isSubmitting },
    getValues,
    handleSubmit,
    register,
    reset,
    setError,
    setValue,
  } = useForm<UpdateAgentDto, unknown, Agent>({
    resolver: zodResolver(schema),
    defaultValues,
  });
  const [avatar, draftName, description, instructions] = useWatch({
    control,
    name: ['avatar', 'name', 'description', 'instructions'],
  });
  const name = draftName.trim();

  const chosen = useRef({ permissionMode: false, folders: false });
  const changeFolders = (folders: string[]) => {
    chosen.current.folders = true;
    setValue('folders', folders, { shouldDirty: true, shouldValidate: true });
  };
  const folderDraft = useFolderDraft(
    () => getValues('folders') ?? [],
    changeFolders,
  );

  const submit = async (agent: Agent) => {
    try {
      await onSubmit(
        isExisting ? withChosenAccess(agent, chosen.current) : agent,
      );
      await navigate(Routes.Agents);
    } catch (error) {
      setApiError({ getValues, setError }, error, {
        [AgentsErrorCode.AgentNameTaken]: 'name',
        [AgentsErrorCode.RuntimeNotFound]: 'runtimeId',
        [AgentsErrorCode.AvatarImageInvalid]: 'avatar',
        [AgentsErrorCode.AvatarImageNotFound]: 'avatar',
      });
    }
  };

  return (
    <React.Fragment>
      <title>{pageTitle(title)}</title>
      <PageHeader>
        <div className='flex min-w-0 items-center gap-1.5'>
          <AgentAvatar avatar={avatar} className='size-4.5' />
          <h1 className='truncate text-sm font-medium select-none'>
            {name || title}
          </h1>
        </div>
        <Button
          variant='ghost'
          size='sm'
          nativeButton={false}
          render={<Link to={Routes.Agents} />}
          className='text-muted-foreground'
        >
          {t('cancel')}
        </Button>
      </PageHeader>
      <PagePanel>
        <div className='grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(min-content,1fr)_auto] overflow-y-auto select-none'>
          <form
            noValidate
            onSubmit={(event) => {
              // A typed folder is easy to forget to add.
              if (folderDraft.add()) void handleSubmit(submit)(event);
              else event.preventDefault();
            }}
            className='grid w-[min(420px,calc(100%-2rem))] content-center gap-3 justify-self-center py-4 md:py-6'
          >
            <Controller
              control={control}
              name='avatar'
              render={({ field, fieldState }) => (
                <AvatarField
                  value={field.value}
                  onChange={field.onChange}
                  error={fieldState.error}
                />
              )}
            />
            <FieldGroup className='mt-1 gap-3'>
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor={ElementId.Name}>{t('name')}</FieldLabel>
                <Input
                  className='murr-field'
                  id={ElementId.Name}
                  maxLength={AgentsLimits.nameMaxLength}
                  autoComplete='off'
                  spellCheck={false}
                  {...register('name')}
                  aria-invalid={!!errors.name}
                  aria-describedby={ElementId.NameMessage}
                  required
                />
                {errors.name ? (
                  <FieldError id={ElementId.NameMessage}>
                    {errorText(errors.name)}
                  </FieldError>
                ) : (
                  <FieldDescription id={ElementId.NameMessage}>
                    {t('nameHint', { name: name || t('nameExample') })}
                  </FieldDescription>
                )}
              </Field>
              <Field data-invalid={!!errors.description}>
                <FieldLabel htmlFor={ElementId.Description}>
                  {t('description')}
                </FieldLabel>
                <Input
                  className='murr-field'
                  id={ElementId.Description}
                  maxLength={AgentsLimits.descriptionMaxLength}
                  autoComplete='off'
                  placeholder={t('descriptionPlaceholder')}
                  {...register('description')}
                  aria-invalid={!!errors.description}
                  aria-describedby={
                    errors.description ? ElementId.DescriptionError : undefined
                  }
                  required
                />
                {errors.description && (
                  <FieldError id={ElementId.DescriptionError}>
                    {errorText(errors.description)}
                  </FieldError>
                )}
              </Field>
              <Field data-invalid={!!errors.instructions}>
                <FieldLabel htmlFor={ElementId.Instructions}>
                  {t('instructions')}
                  <span className='font-normal text-muted-foreground'>
                    {t('optional')}
                  </span>
                </FieldLabel>
                <Textarea
                  className='murr-field max-h-60 min-h-24 overflow-y-auto'
                  id={ElementId.Instructions}
                  placeholder={t('instructionsPlaceholder')}
                  {...register('instructions')}
                  aria-invalid={!!errors.instructions}
                  aria-describedby={
                    errors.instructions
                      ? ElementId.InstructionsError
                      : undefined
                  }
                />
                {errors.instructions && (
                  <FieldError id={ElementId.InstructionsError}>
                    {errorText(errors.instructions)}
                  </FieldError>
                )}
              </Field>
              <Controller
                control={control}
                name='runtimeId'
                render={({ field, fieldState }) => (
                  <RuntimeField
                    ref={field.ref}
                    machines={machines}
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error}
                  />
                )}
              />
              <Controller
                control={control}
                name='permissionMode'
                render={({ field }) => (
                  <AccessField
                    ref={field.ref}
                    value={field.value ?? PermissionMode.Ask}
                    onChange={(mode) => {
                      chosen.current.permissionMode = true;
                      field.onChange(mode);
                    }}
                    savedMode={
                      isExisting ? defaultValues.permissionMode : undefined
                    }
                    savedRuntime={
                      findRuntime(machines, defaultValues.runtimeId)?.runtime
                        .kind
                    }
                  />
                )}
              />
              <Controller
                control={control}
                name='folders'
                render={({ field }) => (
                  <FoldersField
                    ref={field.ref}
                    value={field.value ?? []}
                    onChange={changeFolders}
                    draft={folderDraft}
                    error={errors.folders?.find?.(Boolean) ?? errors.folders}
                    isChanged={isExisting && !!dirtyFields.folders}
                  />
                )}
              />
            </FieldGroup>
            {errors.root && (
              <FieldError className='text-center'>
                {errorText(errors.root)}
              </FieldError>
            )}
            <Button
              type='submit'
              size='lg'
              disabled={isSubmitting || isSubmitDisabled}
              aria-busy={isSubmitting}
              className='mt-1 min-w-33 justify-self-center px-4 text-[15px]'
            >
              {isSubmitting && <Spinner data-icon='inline-start' aria-hidden />}
              {submitLabel}
            </Button>
          </form>
          {hasTemplates && (
            <AgentTemplates
              draft={{ avatar, name: draftName, description, instructions }}
              onSelect={(template) =>
                reset(
                  { ...getValues(), ...template },
                  { keepDefaultValues: true },
                )
              }
            />
          )}
        </div>
      </PagePanel>
    </React.Fragment>
  );
};
