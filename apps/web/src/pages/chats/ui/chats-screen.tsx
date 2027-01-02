import React, { useState } from 'react';
import { generatePath, Link, Navigate } from 'react-router';

import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { pageTitle, useMediaQuery } from '../../../shared/lib';
import { PageHeader, PagePanel } from '../../../shared/ui';
import { WIDE_SCREEN } from '../lib/screen-queries';
import { AgentSection } from '../model/agent-section';
import { chatOfAgent, isArchived } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import { initialMachineChats } from '../model/machine-chats';
import type { OpenChats } from '../model/open-chats';
import { useChats } from '../model/use-chats';
import type { ChatSelection } from '../model/use-selection';

import { AgentList } from './agent-list';
import { AgentMcp } from './agent-mcp';
import { AgentMemory } from './agent-memory';
import { AgentSkills } from './agent-skills';
import { Chat } from './chat';
import { ChatsHeader } from './chats-header';
import { ScreenState } from './screen-state';

type Props = {
  selection: ChatSelection;
  openChats: OpenChats;
  onCloseChat: (agent: ChatAgent, chatId: string) => OpenChats;
  headerActions?: React.ReactNode;
};

export const ChatsScreen: React.FC<Props> = (props) => {
  const { selection, openChats, onCloseChat, headerActions } = props;
  const { agentId, chatId, section } = selection;
  const { agents, machines } = useChats();
  const t = useMessages('chats');
  const isWide = useMediaQuery(WIDE_SCREEN);
  const agent = agents.find(({ id }) => id === agentId);
  const state =
    (agent?.machine && machines[agent.machine.id]) ?? initialMachineChats;

  const chat = agent && chatId ? chatOfAgent(state, agent, chatId) : undefined;
  const isInArchive = !!chat && isArchived(chat);
  const [lastOpenId, setLastOpenId] = useState<string | null>(null);

  if (chat && !isInArchive && lastOpenId !== chat.id) setLastOpenId(chat.id);
  // Once left, it may be archived and opened from the archive later.
  else if (lastOpenId && lastOpenId !== chatId) setLastOpenId(null);
  // Archived while on screen, here or on another device. One that was opened
  // from the archive stays.
  if (agent && isInArchive && lastOpenId === chat.id)
    return (
      <Navigate
        replace
        to={generatePath(Routes.Chat, {
          agentId: agent.id,
          chatId: openChats.byAgent[agent.id]?.shownId ?? agent.mainChatId,
        })}
      />
    );

  // A phone has the list here instead.
  if (isWide && !agentId) {
    const last = agents.find(({ id }) => id === openChats.lastAgentId);
    const shown = last ?? agents[0];
    const shownState = shown?.machine && machines[shown.machine.id];
    const lastChatId = shown && openChats.byAgent[shown.id]?.shownId;
    // Only the machine knows whether the last chat is still there.
    const isKnown =
      !lastChatId || lastChatId === shown.mainChatId || shownState?.isLoaded;
    const isOffline = shownState?.link.status === LinkStatus.Offline;
    if (shown && (isKnown || isOffline || !shown.machine))
      return (
        <Navigate
          replace
          to={generatePath(Routes.Chat, {
            agentId: shown.id,
            chatId: (isKnown && lastChatId) || shown.mainChatId,
          })}
        />
      );
  }

  const chatTitle = chat?.title || t('newChat');
  const isMain = !!agent && chatId === agent.mainChatId;
  const titleOf = (): string => {
    if (!agent) return t('title');
    if (section) return t(section);
    return isMain ? agent.name : chatTitle;
  };
  const title = titleOf();

  const renderMain = () => {
    if (!agent)
      return (
        <ScreenState title={t('agentNotFoundTitle')}>
          {t('agentNotFoundText')}
        </ScreenState>
      );
    if (!agent.machine)
      return (
        <ScreenState
          title={t('noMachineTitle')}
          action={
            <Button
              nativeButton={false}
              render={
                <Link
                  to={generatePath(Routes.EditAgent, { agentId: agent.id })}
                />
              }
            >
              {t('openSettings')}
            </Button>
          }
        >
          {t(section ? 'noMachineForSection' : 'noMachineText')}
        </ScreenState>
      );
    if (section === AgentSection.Skills)
      return (
        <AgentSkills
          key={agent.id}
          agent={agent}
          machine={agent.machine}
          state={state}
        />
      );
    if (section === AgentSection.Mcp)
      return (
        <AgentMcp
          key={agent.id}
          agent={agent}
          machine={agent.machine}
          state={state}
        />
      );
    if (section === AgentSection.Memory)
      return (
        <AgentMemory
          key={agent.id}
          agent={agent}
          machine={agent.machine}
          state={state}
        />
      );
    return (
      <Chat
        key={chatId ?? agent.id}
        agent={agent}
        machine={agent.machine}
        state={state}
        chatId={chatId}
      />
    );
  };

  return (
    <React.Fragment>
      <title>{pageTitle(title)}</title>
      {agent ? (
        <ChatsHeader
          agent={agent}
          state={state}
          selection={selection}
          openChats={openChats}
          onCloseChat={onCloseChat}
          title={isMain ? t('mainChat') : title}
          actions={headerActions}
        />
      ) : (
        <PageHeader>
          <h1 className='truncate text-sm font-medium'>{title}</h1>
          {headerActions}
        </PageHeader>
      )}
      <PagePanel>
        <div className='flex min-h-0 flex-1'>
          <aside
            className={`w-full shrink-0 border-input md:block md:w-70 md:border-r ${agent ? 'hidden' : ''}`}
          >
            <AgentList
              selection={selection}
              openChats={openChats}
              highlightedId={agentId}
            />
          </aside>
          <section
            aria-label={title}
            className={`min-w-0 flex-1 flex-col md:flex ${agent ? 'flex' : 'hidden'}`}
          >
            {renderMain()}
          </section>
        </div>
      </PagePanel>
    </React.Fragment>
  );
};
