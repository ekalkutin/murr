import { XIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, Link } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { AgentAvatar, AvatarMotion } from '../../../shared/ui';
import type { ListedChat } from '../model/all-chats';

type Props = {
  chat: ListedChat;
  onDismiss: () => void;
};

/** Says who took the chat that was just started. */
export const StartedChat: React.FC<Props> = (props) => {
  const { chat, onDismiss } = props;
  const { id, agent, title } = chat;
  const t = useMessages('chats');

  return (
    <div className='flex h-7 animate-chat-entry items-center gap-1.5 pl-2.5 text-[13px] text-muted-foreground'>
      <AgentAvatar
        avatar={agent.avatar}
        motion={AvatarMotion.Lively}
        className='size-4.5'
      />
      <span className='max-w-2/5 shrink-0 truncate'>{agent.name}</span>
      <span className='min-w-0 flex-1 truncate'>{t('took', { title })}</span>
      <Button
        variant='ghost'
        size='sm'
        nativeButton={false}
        render={
          <Link
            to={generatePath(Routes.ChatInAllChats, {
              agentId: agent.id,
              chatId: id,
            })}
          />
        }
      >
        {t('openChat')}
      </Button>
      <Button
        variant='ghost'
        size='icon-sm'
        aria-label={t('hide')}
        onClick={onDismiss}
      >
        <XIcon />
      </Button>
    </div>
  );
};
