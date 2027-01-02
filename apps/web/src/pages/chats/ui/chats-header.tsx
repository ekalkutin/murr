import { ArrowLeftIcon, PlusIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, Link, NavLink, useNavigate } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { useMediaQuery } from '../../../shared/lib';
import { AgentAvatar, AvatarMotion, PageHeader } from '../../../shared/ui';
import { WIDE_SCREEN } from '../lib/screen-queries';
import { AgentSection } from '../model/agent-section';
import {
  archivedChatsOfAgent,
  chatMark,
  chatOfAgent,
  sideChatsOfAgent,
} from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import type { OpenChats } from '../model/open-chats';
import type { ChatSelection } from '../model/use-selection';

import { AgentMenu } from './agent-menu';
import { ChatMenu } from './chat-menu';
import { ChatTabs } from './chat-tabs';
import { MarkBadge } from './mark-badge';
import { SECTION_ICONS } from './section-icons';
import { TabShape } from './tab-shape';

type Props = {
  agent: ChatAgent;
  state: MachineChats;
  selection: ChatSelection;
  openChats: OpenChats;
  onCloseChat: (agent: ChatAgent, chatId: string) => OpenChats;
  title: string;
  actions?: React.ReactNode;
};

export const ChatsHeader: React.FC<Props> = (props) => {
  const { agent, state, selection, title, actions } = props;
  const { openChats, onCloseChat } = props;
  const { chatId, section } = selection;
  const t = useMessages('chats');
  const navigate = useNavigate();
  const isWide = useMediaQuery(WIDE_SCREEN);
  const SectionIcon = section && SECTION_ICONS[section];
  const isMain = chatId === agent.mainChatId;
  const main = chatOfAgent(state, agent, agent.mainChatId);
  const mainMark = main && !isMain ? chatMark(main) : null;
  const sideChats = sideChatsOfAgent(state, agent);
  const archived = archivedChatsOfAgent(state, agent);
  const openIds = new Set(openChats.byAgent[agent.id]?.chatIds);
  // Another window may have closed the tab of the chat that is open here.
  if (chatId && !isMain) openIds.add(chatId);
  const openSideChats = [...openIds].flatMap(
    (id) => chatOfAgent(state, agent, id) ?? [],
  );
  const tabs = chatId || section ? openSideChats : [...openSideChats, null];
  const shownIds = isWide
    ? openSideChats.map(({ id }) => id)
    : chatId
      ? [chatId]
      : [];

  const closeTab = (closedId: string | null) => {
    const next = closedId ? onCloseChat(agent, closedId) : openChats;
    if (closedId !== chatId) return;
    void navigate(
      generatePath(Routes.Chat, {
        agentId: agent.id,
        chatId: next.byAgent[agent.id]?.shownId ?? agent.mainChatId,
      }),
    );
  };

  return (
    <PageHeader className='z-1 items-stretch md:col-start-1 md:pl-72'>
      <h1 className='sr-only'>{title}</h1>
      <div className='flex min-w-0 flex-1 items-center gap-1 text-sm'>
        {!isWide && (
          <Button
            variant='ghost'
            size='icon-sm'
            className='-ml-2'
            aria-label={t('backToList')}
            nativeButton={false}
            render={<Link to={Routes.Chats} />}
          >
            <ArrowLeftIcon />
          </Button>
        )}
        <div className='relative isolate flex h-full max-w-1/2 shrink-0 items-center'>
          {isMain && <TabShape />}
          <NavLink
            to={generatePath(Routes.Chat, {
              agentId: agent.id,
              chatId: agent.mainChatId,
            })}
            title={isMain ? undefined : t('openMainChat')}
            className='flex h-7 min-w-0 items-center gap-1.5 rounded-md pr-2.5 pl-1.5 font-medium text-chat-quiet transition-colors duration-fast not-aria-[current=page]:hover:bg-control-hover hover:text-foreground focus-visible:-outline-offset-1 aria-[current=page]:text-foreground'
          >
            <AgentAvatar
              avatar={agent.avatar}
              motion={AvatarMotion.Lively}
              className='size-5'
            />
            <span className={`truncate ${isWide || isMain ? '' : 'sr-only'}`}>
              {agent.name}
            </span>
            {mainMark && <MarkBadge mark={mainMark} />}
          </NavLink>
        </div>
        {isWide && (tabs.length > 0 || section) && (
          <ChatTabs
            agent={agent}
            state={state}
            tabs={tabs}
            openChatId={chatId}
            openSection={section}
            onClose={closeTab}
          />
        )}
        {!isWide && !isMain && (
          <div className='relative isolate flex h-full min-w-0 items-center'>
            <TabShape />
            {SectionIcon ? (
              <span className='flex min-w-0 items-center gap-1.5 px-2 text-sm'>
                <SectionIcon aria-hidden className='size-3.5 shrink-0' />
                <span className='truncate'>
                  {section === AgentSection.Mcp ? t('mcpTab') : title}
                </span>
              </span>
            ) : (
              <ChatMenu
                agent={agent}
                state={state}
                chats={sideChats}
                archived={archived}
                shownIds={shownIds}
                openChatId={chatId}
                openTitle={title}
              />
            )}
          </div>
        )}
        <Button
          variant='ghost'
          size='icon-sm'
          className='text-navigation'
          aria-label={t('newChat')}
          title={t('newChat')}
          nativeButton={false}
          render={
            <Link to={generatePath(Routes.NewChat, { agentId: agent.id })} />
          }
        >
          <PlusIcon />
        </Button>
        {(isWide || isMain) && sideChats.length + archived.length > 0 && (
          <ChatMenu
            agent={agent}
            state={state}
            chats={sideChats}
            archived={archived}
            shownIds={shownIds}
            openChatId={chatId}
          />
        )}
      </div>
      <div className='flex items-center gap-1'>
        {actions}
        <AgentMenu agent={agent} />
      </div>
    </PageHeader>
  );
};
