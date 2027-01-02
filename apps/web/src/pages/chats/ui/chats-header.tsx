import { ArrowLeftIcon, PlusIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, Link, NavLink, useNavigate } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { AgentAvatar, PageHeader } from '../../../shared/ui';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import type { OpenChats } from '../model/open-chats';
import type { ChatSelection } from '../model/use-selection';

import { ChatTabs } from './chat-tabs';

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
  const { chatId } = selection;
  const t = useMessages('chats');
  const navigate = useNavigate();
  const sideChats = (openChats.byAgent[agent.id]?.chatIds ?? []).flatMap(
    (id) => state.chats[id] ?? [],
  );
  const tabs = chatId ? sideChats : [...sideChats, null];
  const isMain = chatId === agent.mainChatId;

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
    <PageHeader>
      <div className='flex min-w-0 flex-1 items-center gap-1 text-sm'>
        <Button
          variant='ghost'
          size='icon-sm'
          className='-ml-2 md:hidden'
          aria-label={t('backToList')}
          nativeButton={false}
          render={<Link to={Routes.Chats} />}
        >
          <ArrowLeftIcon />
        </Button>
        <NavLink
          to={generatePath(Routes.Chat, {
            agentId: agent.id,
            chatId: agent.mainChatId,
          })}
          title={isMain ? undefined : t('openMainChat')}
          className={`flex h-7 max-w-1/2 shrink-0 items-center gap-1.5 rounded-md pr-2 pl-1.5 font-medium transition-colors duration-fast hover:bg-control-hover ${tabs.length ? 'md:text-muted-foreground md:hover:text-foreground md:aria-[current=page]:bg-control-active md:aria-[current=page]:text-foreground' : ''}`}
        >
          <AgentAvatar avatar={agent.avatar} className='size-5' />
          <span className={`truncate ${isMain ? '' : 'max-md:sr-only'}`}>
            {agent.name}
          </span>
        </NavLink>
        <h1
          className={`flex min-w-0 gap-2 text-muted-foreground md:sr-only ${isMain ? 'sr-only' : ''}`}
        >
          <span className='truncate'>{title}</span>
        </h1>
        {tabs.length > 0 && (
          <div className='hidden min-w-0 md:block'>
            <ChatTabs
              agentId={agent.id}
              tabs={tabs}
              openChatId={chatId}
              onClose={closeTab}
            />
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
      </div>
      {actions}
    </PageHeader>
  );
};
