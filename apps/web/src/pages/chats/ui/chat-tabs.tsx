import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  MessageCircleIcon,
  XIcon,
} from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import { generatePath, NavLink, useNavigate } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@murr/ui/primitives/context-menu';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { IconPress, iconPress } from '../lib/icon-press';
import { chatMark, isArchived } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useArchive } from '../model/use-archive';

import { MarkBadge } from './mark-badge';
import { TabShape } from './tab-shape';

type Props = {
  agent: ChatAgent;
  state: MachineChats;
  /** `null` is a new chat. */
  tabs: (ChatDto | null)[];
  openChatId: string | null;
  onClose: (chatId: string | null) => void;
};

const MIDDLE_BUTTON = 1;

export const ChatTabs: React.FC<Props> = (props) => {
  const { agent, state, tabs, openChatId, onClose } = props;
  const agentId = agent.id;
  const t = useMessages('chats');
  const navigate = useNavigate();
  const { archive, restore, canArchive, canRestore } = useArchive(agent, state);
  const listRef = useRef<HTMLUListElement>(null);
  const openedAt = useRef(0);

  useEffect(() => {
    openedAt.current = performance.now();
  }, [openChatId]);

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [openChatId, tabs.length]);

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
          const title = chat?.title ?? t('newChat');
          const mark = chat && !isArchived(chat) ? chatMark(chat) : null;
          const Icon =
            chat && isArchived(chat) ? ArchiveIcon : MessageCircleIcon;
          const isOpen = chatId === openChatId;
          const path = chatId
            ? generatePath(Routes.Chat, { agentId, chatId })
            : generatePath(Routes.NewChat, { agentId });

          const content = (
            <React.Fragment>
              {isOpen && <TabShape />}
              <NavLink
                to={path}
                title={title}
                onAuxClick={(event) => {
                  if (event.button !== MIDDLE_BUTTON) return;
                  event.preventDefault();
                  onClose(chatId);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Delete') onClose(chatId);
                }}
                className='flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md pr-2 pl-1.5 text-sm text-chat-quiet transition-colors duration-fast not-aria-[current=page]:hover:bg-control-hover hover:text-foreground focus-visible:-outline-offset-1 aria-[current=page]:text-foreground'
              >
                <span
                  className={`grid w-5 shrink-0 place-items-center pointer-fine:group-focus-within/tab:invisible pointer-fine:group-hover/tab:invisible ${isOpen ? 'any-pointer-coarse:invisible' : ''}`}
                >
                  {mark ? (
                    <MarkBadge mark={mark} />
                  ) : (
                    <Icon aria-hidden className='size-3.5' />
                  )}
                </span>
                <span className='truncate'>{title}</span>
              </NavLink>
              <button
                type='button'
                aria-label={t('closeTab', { title })}
                onClick={({ nativeEvent }) => {
                  const press = iconPress({
                    isTouch:
                      nativeEvent instanceof PointerEvent &&
                      nativeEvent.pointerType === 'touch',
                    isOpen,
                    openForMs: performance.now() - openedAt.current,
                  });
                  if (press === IconPress.Close) onClose(chatId);
                  if (press === IconPress.Open) void navigate(path);
                }}
                // Without a pointer to hover, a hidden button would close the tab by surprise.
                className={`absolute left-2 grid size-4 place-items-center rounded-full opacity-0 transition-opacity group-focus-within/tab:opacity-100 group-hover/tab:opacity-100 hover:bg-chat-selected ${isOpen ? 'any-pointer-coarse:opacity-100 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5' : 'pointer-coarse:hidden'}`}
              >
                <XIcon aria-hidden className='size-3' />
              </button>
            </React.Fragment>
          );
          const className =
            'group/tab relative isolate flex w-35 min-w-24 shrink items-center';

          if (!chat)
            return (
              <li key='new' className={className}>
                {content}
              </li>
            );
          return (
            <ContextMenu key={chat.id}>
              <ContextMenuTrigger render={<li className={className} />}>
                {content}
              </ContextMenuTrigger>
              {renderMenu(chat)}
            </ContextMenu>
          );
        })}
      </ul>
    </nav>
  );
};
