import { FoldersIcon, TriangleAlertIcon, UnplugIcon } from 'lucide-react';
import React from 'react';
import { generatePath, Link } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { rejectedActions, rejectionText } from '../model/chat-requests';
import { parallelChats } from '../model/chat-status';
import { ConnectionStatus, type ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { ComposerNotice } from './composer-notice';
import { OFFLINE_TEXTS } from './offline-state';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
  chatId: string | null;
  chat?: ChatDto;
};

export const ChatNotices: React.FC<Props> = (props) => {
  const { agent, machine, state, chatId, chat } = props;
  const { dismissRejection, reconnect } = useChats();
  const t = useMessages('chats');
  const { connection } = state;
  const rejected = chatId ? rejectedActions(state, chatId) : [];
  const [parallel] = chat ? parallelChats(state, chat) : [];

  if (connection.status === ConnectionStatus.Connecting)
    return (
      <p
        role='status'
        className='pb-1.5 text-center text-[13px] text-muted-foreground'
      >
        {t('connecting', { machine: machine.name })}
      </p>
    );

  if (connection.status === ConnectionStatus.Offline)
    return (
      <ComposerNotice
        tone='destructive'
        icon={UnplugIcon}
        title={t('offlineTitle', { machine: machine.name })}
        action={
          <Button
            variant='ghost'
            size='sm'
            onClick={() => reconnect(machine.id)}
          >
            {t('retry')}
          </Button>
        }
      >
        {t(OFFLINE_TEXTS[connection.reason])} {t('offlineAdvice')}
      </ComposerNotice>
    );

  return (
    <React.Fragment>
      {rejected.map(({ command, rejection }) => (
        <ComposerNotice
          key={command.id}
          tone='destructive'
          icon={TriangleAlertIcon}
          title={t('actionFailed', { reason: t(rejectionText(rejection!)) })}
          action={
            <Button
              variant='ghost'
              size='sm'
              onClick={() => dismissRejection(machine.id, command.id)}
            >
              {t('dismiss')}
            </Button>
          }
        />
      ))}
      {parallel && (
        <ComposerNotice
          tone='warning'
          icon={FoldersIcon}
          title={t('parallelTitle')}
          action={
            <Button
              variant='ghost'
              size='sm'
              nativeButton={false}
              render={
                <Link
                  to={generatePath(Routes.Chat, {
                    agentId: parallel.agentId,
                    chatId: parallel.id,
                  })}
                />
              }
            >
              {t('openChat')}
            </Button>
          }
        >
          {t('parallelText', {
            title:
              parallel.id === agent.mainChatId ? t('mainChat') : parallel.title,
          })}
        </ComposerNotice>
      )}
    </React.Fragment>
  );
};
