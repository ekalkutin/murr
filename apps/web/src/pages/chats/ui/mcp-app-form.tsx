import React, { useId, useState } from 'react';

import {
  MCP_CALLBACK_PATH,
  MCP_LOOPBACK_RETURN_URL,
  McpConnectionType,
  McpLimits,
  type ChatsErrorCode,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';
import { Notice } from '@murr/ui/components/notice';
import { Button } from '@murr/ui/primitives/button';
import { Field, FieldDescription, FieldLabel } from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';

import { useMessages } from '../../../shared/i18n';
import { CommandBlock } from '../../../shared/ui';
import { keptConnection } from '../model/mcp-draft';
import type { McpServers } from '../model/use-mcp-servers';
import type { McpReturnWay } from '../model/use-mcp-sign-in';

import { useMcpReason } from './use-mcp-reason';

type Props = {
  server: McpServerDto;
  way: McpReturnWay;
  isOnline: boolean;
  onSave: McpServers['save'];
  onSaved: () => void;
  onCancel: () => void;
};

/** For services that let in only apps registered by hand. */
export const McpAppForm: React.FC<Props> = (props) => {
  const { server, way, isOnline, onSave, onSaved, onCancel } = props;
  const t = useMessages('agentMcp');
  const reasonOf = useMcpReason();
  const id = useId();
  const kept = keptConnection(server.connection);
  const savedId =
    kept.type === McpConnectionType.Url ? kept.app?.clientId : undefined;
  const [clientId, setClientId] = useState(savedId ?? '');
  const [secret, setSecret] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [refusal, setRefusal] = useState<ChatsErrorCode | null>(null);
  const isSecretKept = clientId.trim() === savedId && !secret;

  if (kept.type !== McpConnectionType.Url) return null;

  const save = async () => {
    setIsSaving(true);
    const code = await onSave({
      serverId: server.id,
      name: server.name,
      agentIds: server.agentIds,
      connection: {
        ...kept,
        app: {
          clientId: clientId.trim(),
          clientSecret: isSecretKept ? null : secret,
        },
      },
    });
    setIsSaving(false);
    setRefusal(code);
    if (!code) onSaved();
  };

  return (
    <form
      className='flex flex-col gap-3'
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className='text-[13px]/5 text-description'>{t('appText')}</p>
      <CommandBlock
        command={
          way === 'web'
            ? `${window.location.origin}${MCP_CALLBACK_PATH}`
            : MCP_LOOPBACK_RETURN_URL
        }
        copyLabel={t('copyReturn')}
      />
      <Field>
        <FieldLabel htmlFor={`${id}-id`}>{t('appId')}</FieldLabel>
        <Input
          id={`${id}-id`}
          className='murr-field h-9 font-mono pointer-coarse:h-11'
          autoFocus
          autoCapitalize='none'
          autoComplete='off'
          spellCheck={false}
          maxLength={McpLimits.secretMaxLength}
          value={clientId}
          onChange={(event) => setClientId(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-secret`}>{t('appSecret')}</FieldLabel>
        <Input
          id={`${id}-secret`}
          type='password'
          className='murr-field h-9 font-mono pointer-coarse:h-11'
          autoComplete='off'
          maxLength={McpLimits.secretMaxLength}
          value={secret}
          aria-describedby={`${id}-hint`}
          onChange={(event) => setSecret(event.target.value)}
        />
        <FieldDescription id={`${id}-hint`}>
          {t('appSecretHint')}
        </FieldDescription>
      </Field>
      {refusal && (
        <Notice variant='destructive'>
          {t('notSaved', { reason: reasonOf(refusal) })}
        </Notice>
      )}
      <div className='flex flex-wrap gap-2'>
        <Button
          type='submit'
          size='sm'
          disabled={!isOnline || isSaving || !clientId.trim()}
        >
          {t(isSaving ? 'saving' : 'saveAppAndSignIn')}
        </Button>
        <Button variant='ghost' size='sm' onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
};
