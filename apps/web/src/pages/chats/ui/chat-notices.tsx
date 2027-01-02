import { FoldersIcon, TriangleAlertIcon } from 'lucide-react';
import React from 'react';
import { generatePath, Link } from 'react-router';

import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { rejectedActions, rejectionText } from '../model/chat-requests';
import { parallelChats } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { ComposerNotice } from './composer-notice';
import { OfflineNotice } from './offline-notice';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
  /** `null` for a chat that is only being written. */
  chatId: string | null;
};

export const ChatNotices: React.FC<Props> = (props) => {
  const { agent, machine, state, chatId } = props;
  const { dismissRejection, reconnect } = useChats();
  const t = useMessages('chats');
  const { link } = state;
  const rejected = chatId ? rejectedActions(state, chatId) : [];
  const [parallel] = parallelChats(state, agent.id, chatId);

  if (link.status === LinkStatus.Offline)
    return (
      <OfflineNotice
        machineName={machine.name}
        failure={link.failure}
        onRetry={() => reconnect(machine.id)}
      />
    );

  if (link.status !== LinkStatus.Online)
    return (
      <p
        role='status'
        className='pb-1.5 text-center text-[13px] text-muted-foreground'
      >
        {t(
          link.status === LinkStatus.Reconnecting
            ? 'reconnecting'
            : 'connecting',
          { machine: machine.name },
        )}
      </p>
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
