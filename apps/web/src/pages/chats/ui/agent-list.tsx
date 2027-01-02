import type React from 'react';
import { generatePath, useNavigate } from 'react-router';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { chatsOfAgent } from '../model/chat-status';
import { initialMachineChats } from '../model/machine-chats';
import { chatToOpen, type OpenChats } from '../model/open-chats';
import { useChats } from '../model/use-chats';
import type { ChatSelection } from '../model/use-selection';

import { AgentRow } from './agent-row';

type Props = {
  selection: ChatSelection;
  openChats: OpenChats;
  /** Not only the agent on screen: the list of all chats keeps the last one. */
  highlightedId: string | null;
};

export const AgentList: React.FC<Props> = (props) => {
  const { selection, openChats, highlightedId } = props;
  const { agents, machines } = useChats();
  const t = useMessages('chats');
  const navigate = useNavigate();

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
          const isSelected = selection.agentId === agent.id;

          return (
            <li key={agent.id}>
              <AgentRow
                agent={agent}
                state={state}
                chats={chats}
                openChatId={isSelected ? selection.chatId : null}
                isSelected={agent.id === highlightedId}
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
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
