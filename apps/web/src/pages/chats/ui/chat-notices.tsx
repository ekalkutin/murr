import { TriangleAlertIcon } from 'lucide-react';
import React from 'react';

import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { rejectedActions, rejectionText } from '../model/chat-requests';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { ComposerNotice } from './composer-notice';
import { OfflineNotice } from './offline-notice';

type Props = {
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
  /** `null` for a chat that is only being written. */
  chatId: string | null;
};

export const ChatNotices: React.FC<Props> = (props) => {
  const { machine, state, chatId } = props;
  const { dismissRejection, reconnect } = useChats();
  const t = useMessages('chats');
  const { link } = state;
  const rejected = chatId ? rejectedActions(state, chatId) : [];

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
    </React.Fragment>
  );
};
