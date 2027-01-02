import type React from 'react';

import { LinkStatus, type LinkState } from '@murr/link/client';
import { Notice } from '@murr/ui/components/notice';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import type { ChatAgent } from '../model/chats-source';
import { useChats } from '../model/use-chats';

import { useLinkFailureTexts } from './link-failure-text';

type Props = {
  machine: NonNullable<ChatAgent['machine']>;
  link: LinkState;
};

/** Why nothing can be done on the machine right now. */
export const LinkNotice: React.FC<Props> = (props) => {
  const { machine, link } = props;
  const { reconnect } = useChats();
  const t = useMessages('chats');
  const failureText = useLinkFailureTexts();

  if (link.status !== LinkStatus.Offline)
    return (
      <p role='status' className='text-[13px] text-muted-foreground'>
        {t(
          link.status === LinkStatus.Reconnecting
            ? 'reconnecting'
            : 'connecting',
          { machine: machine.name },
        )}
      </p>
    );

  const { title, text } = failureText(link.failure, machine.name);
  return (
    <Notice
      variant='destructive'
      action={
        <Button variant='ghost' size='sm' onClick={() => reconnect(machine.id)}>
          {t('retry')}
        </Button>
      }
    >
      {title}. {text}
    </Notice>
  );
};
