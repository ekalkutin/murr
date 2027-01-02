import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  MessageCircleIcon,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useRef } from 'react';
import { generatePath } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';
import {
  ContextMenuContent,
  ContextMenuItem,
} from '@murr/ui/primitives/context-menu';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { SECTION_ROUTES, type AgentSection } from '../model/agent-section';
import { chatMark, isArchived } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useArchive } from '../model/use-archive';

import { ChatTab } from './chat-tab';
import { SECTION_ICONS } from './section-icons';

type Props = {
  agent: ChatAgent;
  state: MachineChats;
  /** `null` is a new chat. */
  tabs: (ChatDto | null)[];
  openChatId: string | null;
  /** Has a tab only while it is open. */
  openSection: AgentSection | null;
  onClose: (chatId: string | null) => void;
};

export const ChatTabs: React.FC<Props> = (props) => {
  const { agent, state, tabs, openChatId, openSection, onClose } = props;
  const agentId = agent.id;
  const t = useMessages('chats');
  const { archive, restore, canArchive, canRestore } = useArchive(agent, state);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [openChatId, openSection, tabs.length]);

  const renderMenu = (chat: ChatDto) => (
    <ContextMenuContent aria-label={t('chatActions')}>
      {isArchived(chat) ? (
        <ContextMenuItem
          disabled={!canRestore(chat)}
          onClick={() => restore(chat)}
        >
          <ArchiveRestoreIcon aria-hidden />
          {t('restore')}
        </ContextMenuItem>
      ) : (
        <ContextMenuItem
          disabled={!canArchive(chat)}
          onClick={() => archive(chat)}
        >
          <ArchiveIcon aria-hidden />
          {t('archive')}
        </ContextMenuItem>
      )}
    </ContextMenuContent>
  );

  return (
    <nav aria-label={t('openChats')} className='-ml-1 h-full min-w-0'>
      <ul
        ref={listRef}
        className='flex h-full scroll-fade-x scrollbar-none gap-1 overflow-x-auto px-2.25'
      >
        {tabs.map((chat) => {
          const chatId = chat?.id ?? null;
          const isInArchive = !!chat && isArchived(chat);

          return (
            <ChatTab
              key={chatId ?? 'new'}
              path={
                chatId
                  ? generatePath(Routes.Chat, { agentId, chatId })
                  : generatePath(Routes.NewChat, { agentId })
              }
              title={chat?.title ?? t('newChat')}
              icon={isInArchive ? ArchiveIcon : MessageCircleIcon}
              mark={chat && !isInArchive ? chatMark(chat) : null}
              isOpen={chatId === openChatId && !openSection}
              onClose={() => onClose(chatId)}
              menu={chat && renderMenu(chat)}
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
