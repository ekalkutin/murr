import { MessageCircleIcon, NotebookPenIcon } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef } from 'react';
import { generatePath } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { chatMark } from '../model/chat-status';

import { ChatTab } from './chat-tab';

type Props = {
  agentId: string;
  /** `null` is a new chat. */
  tabs: (ChatDto | null)[];
  openChatId: string | null;
  /** Has a tab only while it is open. */
  isMemoryOpen: boolean;
  onClose: (chatId: string | null) => void;
};

export const ChatTabs: React.FC<Props> = (props) => {
  const { agentId, tabs, openChatId, isMemoryOpen, onClose } = props;
  const t = useMessages('chats');
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [openChatId, isMemoryOpen, tabs.length]);

  return (
    <nav aria-label={t('openChats')} className='-ml-1 h-full min-w-0'>
      <ul
        ref={listRef}
        className='flex h-full scroll-fade-x scrollbar-none gap-1 overflow-x-auto px-2.25'
      >
        {tabs.map((chat) => {
          const chatId = chat?.id ?? null;

          return (
            <ChatTab
              key={chatId ?? 'new'}
              path={
                chatId
                  ? generatePath(Routes.Chat, { agentId, chatId })
                  : generatePath(Routes.NewChat, { agentId })
              }
              title={chat?.title ?? t('newChat')}
              icon={MessageCircleIcon}
              mark={chat && chatMark(chat)}
              isOpen={chatId === openChatId && !isMemoryOpen}
              onClose={() => onClose(chatId)}
            />
          );
        })}
        {isMemoryOpen && (
          <ChatTab
            path={generatePath(Routes.AgentMemory, { agentId })}
            title={t('memory')}
            icon={NotebookPenIcon}
            isOpen
            onClose={() => onClose(null)}
          />
        )}
      </ul>
    </nav>
  );
};
