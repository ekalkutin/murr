import type React from 'react';
import { useState } from 'react';
import { generatePath, useNavigate } from 'react-router';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { useMediaQuery, WIDE_SCREEN } from '../lib/use-media-query';
import { chatsOfAgent } from '../model/chat-status';
import { initialMachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { AgentChats } from './agent-chats';
import { AgentRow } from './agent-row';

type Props = {
  agentId: string | null;
  chatId: string | null;
};

export const AgentList: React.FC<Props> = (props) => {
  const { agentId, chatId } = props;
  const { agents, machines } = useChats();
  const t = useMessages('chats');
  const navigate = useNavigate();
  const isWide = useMediaQuery(WIDE_SCREEN);
  const [touched, setTouched] = useState<{
    selection: string | null;
    openId: string | null;
  }>();
  // Opening a chat of another agent shows the chats of that agent.
  const openId =
    touched && touched.selection === agentId ? touched.openId : agentId;

  const choose = (id: string, latestChatId: string | undefined) => {
    if (!isWide || id === agentId) {
      setTouched({ selection: agentId, openId: openId === id ? null : id });
      return;
    }
    void navigate(
      latestChatId
        ? generatePath(Routes.Chat, { agentId: id, chatId: latestChatId })
        : generatePath(Routes.NewChat, { agentId: id }),
    );
  };

  return (
    <nav
      aria-label={t('agents')}
      className='h-full overflow-y-auto p-1 select-none'
    >
      <ul className='flex flex-col gap-1'>
        {agents.map((agent) => {
          const state =
            (agent.machine && machines[agent.machine.id]) ??
            initialMachineChats;
          const chats = chatsOfAgent(state, agent.id);
          const isOpen = openId === agent.id;

          return (
            <li key={agent.id}>
              <AgentRow
                agent={agent}
                chats={chats}
                connection={state.connection}
                isSelected={agentId === agent.id}
                isOpen={isOpen}
                onClick={() => choose(agent.id, chats[0]?.id)}
              />
              {isOpen && (
                <AgentChats
                  agent={agent}
                  chats={chats}
                  isLoading={!!agent.machine && !state.isLoaded}
                  connection={state.connection}
                  openChatId={chatId}
                />
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
