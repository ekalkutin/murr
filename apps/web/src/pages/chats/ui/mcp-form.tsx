import { zodResolver } from '@hookform/resolvers/zod';
import React, { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
  ChatsErrorCode,
  McpConnectionType,
  McpLimits,
  type McpServerDto,
  type SaveMcpServerDto,
} from '@murr/contracts/daemon/chats';
import { Notice } from '@murr/ui/components/notice';
import { Button } from '@murr/ui/primitives/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';
import { Tabs, TabsList, TabsTrigger } from '@murr/ui/primitives/tabs';

import { useMessages } from '../../../shared/i18n';
import { splitCommandLine } from '../lib/command-line';
import { nameOfAddress, nameOfCommand } from '../lib/mcp-name';
import {
  connectionOfDraft,
  draftOf,
  isAnotherAddress,
  isUnencrypted,
  mcpDraftSchema,
  splitAddress,
  type McpDraft,
  type McpDraftProblem,
} from '../model/mcp-draft';

import { McpSecretsField } from './mcp-secrets-field';
import { SplitViewPane } from './split-view-pane';
import { useMcpReason } from './use-mcp-reason';

type Props = {
  machineName: string;
  /** `null` for a new one. */
  server: McpServerDto | null;
  isOnline: boolean;
  linkNotice?: React.ReactNode;
  onSave: (
    draft: Pick<SaveMcpServerDto, 'name' | 'connection'>,
  ) => Promise<ChatsErrorCode | null>;
  onClose: () => void;
};

export const McpForm: React.FC<Props> = (props) => {
  const { machineName, server, isOnline, linkNotice, onSave, onClose } = props;
  const t = useMessages('agentMcp');
  const reasonOf = useMcpReason();
  const id = useId();
  const [refusal, setRefusal] = useState<ChatsErrorCode | null>(null);
  const form = useForm<McpDraft>({
    resolver: zodResolver(mcpDraftSchema(server)),
    defaultValues: draftOf(server),
  });
  const { register, getValues, setValue, setError } = form;
  const { errors, isSubmitting, dirtyFields } = form.formState;
  const [type, name, url, query] = useWatch({
    control: form.control,
    name: ['type', 'name', 'url', 'query'],
  });
  const isAddress = type === McpConnectionType.Url;
  const isMoved = isAnotherAddress(server, url);

  const suggestName = (suggested: string) => {
    if (server || dirtyFields.name) return;
    setValue('name', suggested, { shouldValidate: form.formState.isSubmitted });
  };

  const tidyAddress = () => {
    const split = splitAddress(getValues('url'));
    setValue('url', split.url, { shouldDirty: true });
    if (split.query.length)
      setValue('query', [...getValues('query'), ...split.query]);
  };

  const save = form.handleSubmit(async (draft) => {
    setRefusal(null);
    const code = await onSave({
      name: draft.name,
      connection: connectionOfDraft(draft, server),
    });
    if (code === ChatsErrorCode.McpNameTaken)
      setError('name', { type: code }, { shouldFocus: true });
    else setRefusal(code);
  });

  const problemOf = (field: 'name' | 'url' | 'commandLine'): string | null => {
    const error = errors[field];
    if (!error) return null;
    if (error.type === ChatsErrorCode.McpNameTaken) return t('reasonNameTaken');
    return t(error.message as McpDraftProblem);
  };

  const renderField = (
    field: 'name' | 'url' | 'commandLine',
    label: string,
    hint: string,
    input: React.ComponentProps<'input'>,
  ) => {
    const problem = problemOf(field);

    return (
      <Field data-invalid={!!problem || undefined}>
        <FieldLabel htmlFor={`${id}-${field}`}>{label}</FieldLabel>
        <Input
          id={`${id}-${field}`}
          className='murr-field h-9 font-mono pointer-coarse:h-11'
          autoCapitalize='none'
          autoComplete='off'
          spellCheck={false}
          aria-invalid={!!problem || undefined}
          aria-describedby={`${id}-${field}-hint`}
          {...input}
        />
        {problem ? (
          <FieldError id={`${id}-${field}-hint`}>{problem}</FieldError>
        ) : (
          <FieldDescription id={`${id}-${field}-hint`}>{hint}</FieldDescription>
        )}
      </Field>
    );
  };

  return (
    <SplitViewPane
      title={server ? t('editServer', { name: server.name }) : t('newServer')}
      backLabel={t('backToServers')}
      onBack={onClose}
      linkNotice={linkNotice}
      notice={
        refusal && (
          <Notice variant='destructive'>
            {t('notSaved', { reason: reasonOf(refusal) })}
          </Notice>
        )
      }
      footer={
        <React.Fragment>
          <Button variant='ghost' size='sm' onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button
            type='submit'
            form={id}
            size='sm'
            disabled={!isOnline || isSubmitting}
          >
            {t(isSubmitting ? 'saving' : server ? 'save' : 'add')}
          </Button>
        </React.Fragment>
      }
    >
      <form
        id={id}
        noValidate
        className='flex max-w-xl flex-col gap-5'
        onSubmit={(event) => {
          tidyAddress();
          void save(event);
        }}
      >
        <h2 className='hidden text-base/6 font-semibold @2xl:block'>
          {server ? t('editServer', { name: server.name }) : t('newServer')}
        </h2>
        {!server && (
          <Tabs
            value={type}
            onValueChange={(next) => {
              setValue('type', next as McpConnectionType);
              form.clearErrors();
            }}
          >
            <TabsList aria-label={t('connectionType')}>
              <TabsTrigger value={McpConnectionType.Url} className='px-3'>
                {t('byAddress')}
              </TabsTrigger>
              <TabsTrigger value={McpConnectionType.Command} className='px-3'>
                {t('byCommand')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {isAddress ? (
          <React.Fragment key={type}>
            {renderField('url', t('address'), t('addressHint'), {
              inputMode: 'url',
              autoFocus: !server,
              placeholder: 'https://mcp.notion.com/mcp',
              ...register('url', {
                onChange: ({ target }) =>
                  suggestName(nameOfAddress(target.value)),
                onBlur: tidyAddress,
              }),
            })}
            {isUnencrypted(url) && (
              <p className='-mt-3 text-sm text-warning-text'>
                {t('unencrypted')}
              </p>
            )}
            {isMoved && (
              <p role='status' className='-mt-3 text-sm text-warning-text'>
                {t('anotherAddress')}
              </p>
            )}
            {query.length > 0 && (
              <McpSecretsField
                form={form}
                name='query'
                title={t('query')}
                addLabel={t('addQuery')}
                namePlaceholder='key'
                areSavedKept={!isMoved}
              />
            )}
            <McpSecretsField
              form={form}
              name='headers'
              title={t('headers')}
              hint={t('headersHint')}
              addLabel={t('addHeader')}
              firstName='Authorization'
              namePlaceholder='X-Api-Key'
              valuePlaceholder='Bearer …'
              areSavedKept={!isMoved}
            />
          </React.Fragment>
        ) : (
          <React.Fragment key={type}>
            {renderField(
              'commandLine',
              t('command'),
              t('commandHint', { machine: machineName }),
              {
                autoFocus: !server,
                placeholder: 'npx -y @modelcontextprotocol/server-memory',
                ...register('commandLine', {
                  onChange: ({ target }) =>
                    suggestName(nameOfCommand(splitCommandLine(target.value))),
                }),
              },
            )}
            <McpSecretsField
              form={form}
              name='env'
              title={t('env')}
              addLabel={t('addEnv')}
              namePlaceholder='API_KEY'
              areSavedKept
            />
          </React.Fragment>
        )}
        {renderField(
          'name',
          t('name'),
          t('nameHint', { name: name || 'notion' }),
          { maxLength: McpLimits.nameMaxLength, ...register('name') },
        )}
      </form>
    </SplitViewPane>
  );
};
