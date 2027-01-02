import { MonitorOffIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, Link } from 'react-router';

import { ChatCommand } from '@murr/contracts/daemon/chats';
import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { DraftKind, draftName } from '../model/chat-drafts';
import type { ChatAgent } from '../model/chats-source';
import { initialMachineChats, isOnline } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { AgentPicker } from './agent-picker';
import { ChatNotices } from './chat-notices';
import { Composer } from './composer';
import { ComposerNotice } from './composer-notice';

const DRAFT_NAME = draftName(DraftKind.Message, null, null);

type Props = {
  agent: ChatAgent;
  onAgentChange: (agent: ChatAgent) => void;
  onStart: (chatId: string) => void;
  takesFocus: boolean;
};

/** Starts a chat with any agent without leaving the list. */
export const NewChatForm: React.FC<Props> = (props) => {
  const { agent, onAgentChange, onStart, takesFocus } = props;
  const { agents, machines, send } = useChats();
  const t = useMessages('chats');
  const { machine } = agent;
  const state = (machine && machines[machine.id]) ?? initialMachineChats;
  const isFirstConnection =
    state.link.status === LinkStatus.Connecting && !state.isLoaded;

  const start = (text: string) => {
    if (!machine) return;
    const chatId = crypto.randomUUID();
    send(machine.id, {
      command: ChatCommand.CreateChat,
      data: {
        chatId,
        agentId: agent.id,
        message: { id: crypto.randomUUID(), text },
      },
    });
    onStart(chatId);
  };

  return (
    <div>
      {!machine && (
        <ComposerNotice
          tone='warning'
          icon={MonitorOffIcon}
          title={t('noMachineTitle')}
          action={
            <Button
              variant='ghost'
              size='sm'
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
        </ComposerNotice>
      )}
      {machine && !isFirstConnection && (
        <ChatNotices
          agent={agent}
          machine={machine}
          state={state}
          chatId={null}
        />
      )}
      <div className='relative'>
        <Composer
          draftName={DRAFT_NAME}
          label={t('whatToDo')}
          placeholder={t('whatToDo')}
          sendLabel={t('startChat')}
          startAction={
            <AgentPicker
              agents={agents}
              agent={agent}
              onChange={onAgentChange}
            />
          }
          takesFocus={takesFocus}
          isOnline={isOnline(state) && state.isLoaded}
          onSend={start}
          isStopping={false}
        />
      </div>
    </div>
  );
};
