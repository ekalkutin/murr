import { MessageSquareIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, Link } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import type { ListedChat } from '../model/all-chats';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';

import { Chat } from './chat';
import { STATUS_VIEWS } from './listed-status-view';
import { ProgressMark } from './progress-mark';
import { SidePanel } from './side-panel';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
  chatId: string;
  /** Missing while chats load and after the chat is deleted. */
  chat?: ListedChat;
};

export const ChatPanel: React.FC<Props> = (props) => {
  const { agent, machine, state, chatId, chat } = props;
  const t = useMessages('chats');
  const title = chat?.title ?? agent.name;

  return (
    <SidePanel
      chatId={chatId}
      label={t('chatPanel', { title })}
      title={title}
      mark={
        chat && <ProgressMark progress={STATUS_VIEWS[chat.status].progress} />
      }
      actions={
        <Button
          variant='ghost'
          size='icon-sm'
          className='text-navigation'
          aria-label={t('openInChats')}
          title={t('openInChats')}
          nativeButton={false}
          render={
            <Link
              to={generatePath(Routes.Chat, { agentId: agent.id, chatId })}
            />
          }
        >
          <MessageSquareIcon />
        </Button>
      }
    >
      <Chat
        key={chatId}
        agent={agent}
        machine={machine}
        state={state}
        chatId={chatId}
      />
    </SidePanel>
  );
};
