import type React from 'react';
import { useState } from 'react';
import { generatePath, useNavigate } from 'react-router';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { chatsOfAgent, sideChatsOfAgent } from '../model/chat-status';
import { initialMachineChats } from '../model/machine-chats';
import { chatToOpen, type OpenChats } from '../model/open-chats';
import { useChats } from '../model/use-chats';
import type { ChatSelection } from '../model/use-selection';

import { AgentChats } from './agent-chats';
import { AgentRow } from './agent-row';

type Props = {
  selection: ChatSelection;
  openChats: OpenChats;
};

export const AgentList: React.FC<Props> = (props) => {
  const { selection, openChats } = props;
  const { agents, machines } = useChats();
  const t = useMessages('chats');
  const navigate = useNavigate();
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  const toggle = (agentId: string) =>
    setExpandedIds(
      expandedIds.includes(agentId)
        ? expandedIds.filter((id) => id !== agentId)
        : [...expandedIds, agentId],
    );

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
          const sideChats = sideChatsOfAgent(state, agent);
          const isSelected = selection.agentId === agent.id;
          const isExpanded = expandedIds.includes(agent.id);

          return (
            <li key={agent.id}>
              <AgentRow
                agent={agent}
                state={state}
                chats={chats}
                openChatId={isSelected ? selection.chatId : null}
                isSelected={isSelected}
                hasSideChats={sideChats.length > 0}
                isExpanded={isExpanded}
                onToggle={() => toggle(agent.id)}
                onOpen={() =>
                  void navigate(
                    generatePath(Routes.Chat, {
                      agentId: agent.id,
                      chatId: chatToOpen(
                        agent,
                        chats,
                        isSelected
                          ? (selection.chatId ?? undefined)
                          : openChats.byAgent[agent.id]?.shownId,
                        isSelected,
                      ),
                    }),
                  )
                }
              />
              {isExpanded && sideChats.length > 0 && (
                <AgentChats
                  agent={agent}
                  chats={sideChats}
                  openChatId={selection.chatId}
                />
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
