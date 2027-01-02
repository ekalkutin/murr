import React from 'react';
import { generatePath, Link, Navigate } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { PagePanel } from '../../../shared/ui';
import { useMediaQuery, WIDE_SCREEN } from '../lib/use-media-query';
import { chatsOfAgent } from '../model/chat-status';
import { ConnectionStatus } from '../model/chats-source';
import { initialMachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';
import type { ChatSelection } from '../model/use-selection';

import { AgentList } from './agent-list';
import { Chat } from './chat';
import { ChatsHeader } from './chats-header';
import { ScreenState } from './screen-state';

type Props = {
  selection: ChatSelection;
  headerActions?: React.ReactNode;
};

export const ChatsScreen: React.FC<Props> = (props) => {
  const { selection, headerActions } = props;
  const { agentId, chatId } = selection;
  const { agents, machines } = useChats();
  const t = useMessages('chats');
  const isWide = useMediaQuery(WIDE_SCREEN);
  const [firstAgent] = agents;
  const agent = agents.find(({ id }) => id === agentId);
  const state =
    (agent?.machine && machines[agent.machine.id]) ?? initialMachineChats;

  // A phone has the list here instead.
  if (isWide && !agentId && firstAgent) {
    const first =
      (firstAgent.machine && machines[firstAgent.machine.id]) ??
      initialMachineChats;
    const [latest] = chatsOfAgent(first, firstAgent.id);
    const isWaiting =
      firstAgent.machine !== null &&
      !first.isLoaded &&
      first.connection.status !== ConnectionStatus.Offline;
    if (!isWaiting)
      return (
        <Navigate
          replace
          to={
            latest
              ? generatePath(Routes.Chat, {
                  agentId: firstAgent.id,
                  chatId: latest.id,
                })
              : generatePath(Routes.NewChat, { agentId: firstAgent.id })
          }
        />
      );
  }

  const chatTitle = chatId && state.chats[chatId]?.title;
  const title = agent ? (chatTitle ?? t('newChat')) : t('title');

  const renderMain = () => {
    if (!agent)
      return (
        <ScreenState title={t('chooseTitle')}>{t('chooseText')}</ScreenState>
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
          {t('noMachineText')}
        </ScreenState>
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
      <ChatsHeader agent={agent} title={title} actions={headerActions} />
      <PagePanel>
        <div className='flex min-h-0 flex-1'>
          <aside
            className={`w-full shrink-0 border-input md:block md:w-70 md:border-r ${agentId ? 'hidden' : ''}`}
          >
            <AgentList agentId={agentId} chatId={chatId} />
          </aside>
          <section
            aria-label={title}
            className={`min-w-0 flex-1 flex-col md:flex ${agentId ? 'flex' : 'hidden'}`}
          >
            {renderMain()}
          </section>
        </div>
      </PagePanel>
    </React.Fragment>
  );
};
