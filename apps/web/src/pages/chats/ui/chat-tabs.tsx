import { MessageCircleIcon } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef } from 'react';
import { generatePath } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { SECTION_ROUTES, type AgentSection } from '../model/agent-section';
import { chatMark } from '../model/chat-status';

import { ChatTab } from './chat-tab';
import { SECTION_ICONS } from './section-icons';

type Props = {
  agentId: string;
  /** `null` is a new chat. */
  tabs: (ChatDto | null)[];
  openChatId: string | null;
  /** Has a tab only while it is open. */
  openSection: AgentSection | null;
  onClose: (chatId: string | null) => void;
};

export const ChatTabs: React.FC<Props> = (props) => {
  const { agentId, tabs, openChatId, openSection, onClose } = props;
  const t = useMessages('chats');
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [openChatId, openSection, tabs.length]);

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
              isOpen={chatId === openChatId && !openSection}
              onClose={() => onClose(chatId)}
            />
          );
        })}
        {openSection && (
          <ChatTab
            path={generatePath(SECTION_ROUTES[openSection], { agentId })}
            title={t(openSection)}
            icon={SECTION_ICONS[openSection]}
            isOpen
            onClose={() => onClose(null)}
          />
        )}
      </ul>
    </nav>
  );
};
