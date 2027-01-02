import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  MessageSquareIcon,
} from 'lucide-react';
import React from 'react';
import { generatePath, Link } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import type { ListedChat } from '../model/all-chats';
import { chatOfAgent, isArchived } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useArchive } from '../model/use-archive';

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
  const { archive, restore, canArchive, canRestore } = useArchive(agent, state);
  const saved = chatOfAgent(state, agent, chatId);

  const renderArchiving = () => {
    if (!saved) return null;
    const isInArchive = isArchived(saved);
    const label = isInArchive ? t('restore') : t('archive');
    return (
      <Button
        variant='ghost'
        size='icon-sm'
        className='text-navigation'
        aria-label={label}
        title={label}
        disabled={isInArchive ? !canRestore(saved) : !canArchive(saved)}
        // The focus stays when the button becomes disabled for a moment.
        focusableWhenDisabled
        onClick={() => (isInArchive ? restore(saved) : archive(saved))}
      >
        {isInArchive ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
      </Button>
    );
  };

  return (
    <SidePanel
      chatId={chatId}
      label={t('chatPanel', { title })}
      title={title}
      mark={
        chat && <ProgressMark progress={STATUS_VIEWS[chat.status].progress} />
      }
      actions={
        <React.Fragment>
          {renderArchiving()}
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
                onClick={() => saved && restore(saved)}
              />
            }
          >
            <MessageSquareIcon />
          </Button>
        </React.Fragment>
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
