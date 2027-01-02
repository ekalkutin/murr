import type React from 'react';
import { useEffect, useMemo } from 'react';
import { generatePath, Link, useNavigate } from 'react-router';

import {
  ChatCommand,
  ChatItemKind,
  QuestionFormStatus,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { AgentAvatar } from '../../../shared/ui';
import { agentColorStyle } from '../lib/agent-color';
import { buildFeed } from '../model/chat-feed';
import { isRequested, rejectedActions } from '../model/chat-requests';
import { isActive } from '../model/chat-status';
import { ConnectionStatus, type ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { ChatFeed } from './chat-feed';
import { ChatNotices } from './chat-notices';
import { ChatSkeleton } from './chat-skeleton';
import { Composer } from './composer';
import { OfflineState } from './offline-state';
import { ScreenState } from './screen-state';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
  /** `null` until the first message of a new chat. */
  chatId: string | null;
};

export const Chat: React.FC<Props> = (props) => {
  const { agent, machine, state, chatId } = props;
  const t = useMessages('chats');
  const navigate = useNavigate();
  const { send, reconnect } = useChats();
  const { connection } = state;
  const chat = chatId ? state.chats[chatId] : undefined;
  const feed = useMemo(
    () => (chatId ? buildFeed(state, chatId) : []),
    [state, chatId],
  );
  const isOnline = connection.status === ConnectionStatus.Online;
  const needsHistory =
    isOnline &&
    !!chat &&
    !state.histories[chat.id] &&
    !isRequested(state, chat.id, ChatCommand.LoadItems) &&
    !rejectedActions(state, chat.id).some(
      ({ command }) => command.command === ChatCommand.LoadItems,
    );

  useEffect(() => {
    if (needsHistory && chatId)
      send(machine.id, {
        command: ChatCommand.LoadItems,
        data: { chatId, beforePosition: null },
      });
  }, [needsHistory, chatId, machine.id, send]);

  if (state.isUnsupported)
    return (
      <ScreenState title={t('unsupportedTitle')}>
        {t('unsupportedText', { machine: machine.name })}
      </ScreenState>
    );
  if (!state.isLoaded)
    return connection.status === ConnectionStatus.Offline ? (
      <OfflineState
        machineName={machine.name}
        reason={connection.reason}
        onRetry={() => reconnect(machine.id)}
      />
    ) : (
      <ChatSkeleton />
    );
  if (chatId && !chat && !feed.length)
    return (
      <ScreenState
        title={t('notFoundTitle')}
        action={
          <Button
            nativeButton={false}
            render={
              <Link to={generatePath(Routes.NewChat, { agentId: agent.id })} />
            }
          >
            {t('newChat')}
          </Button>
        }
      >
        {t('notFoundText')}
      </ScreenState>
    );

  const sendMessage = (text: string) => {
    const message = { id: crypto.randomUUID(), text };
    if (chat) {
      send(machine.id, {
        command: ChatCommand.SendMessage,
        data: { chatId: chat.id, message },
      });
      return;
    }
    const newChatId = crypto.randomUUID();
    send(machine.id, {
      command: ChatCommand.CreateChat,
      data: { chatId: newChatId, agentId: agent.id, message },
    });
    void navigate(
      generatePath(Routes.Chat, { agentId: agent.id, chatId: newChatId }),
      { replace: true },
    );
  };

  const asksQuestions = feed.some(
    (entry) =>
      entry.kind === 'item' &&
      entry.item.kind === ChatItemKind.QuestionForm &&
      entry.item.status === QuestionFormStatus.Pending,
  );
  const activeRun = chat && isActive(chat.latestRun) ? chat.latestRun : null;

  return (
    <div
      className='flex min-h-0 flex-1 flex-col'
      style={agentColorStyle(agent.avatar)}
    >
      <div className='flex min-h-0 flex-1 flex-col'>
        {!chatId && (
          <div className='flex flex-1 flex-col items-center justify-center gap-2 overflow-y-auto p-6 text-center'>
            <AgentAvatar avatar={agent.avatar} isAlive className='size-16' />
            <p className='mt-2 text-[15px] text-muted-foreground'>
              {t('ready', { name: agent.name })}
            </p>
            <h2 className='text-[32px]/10 font-semibold text-balance'>
              {t('readyTitle')}
            </h2>
            <p className='max-w-100 text-[15px]/5.5 text-balance text-muted-foreground'>
              {agent.description}
            </p>
          </div>
        )}
        {chatId &&
          (feed.length ? (
            <ChatFeed
              agent={agent}
              machineId={machine.id}
              state={state}
              chatId={chatId}
              chat={chat}
              feed={feed}
            />
          ) : (
            <ChatSkeleton />
          ))}
      </div>
      <div className='mx-auto w-full max-w-chat shrink-0 px-1.5 pb-1.5'>
        <ChatNotices
          machine={machine}
          state={state}
          chatId={chatId}
          chat={chat}
        />
        <div className='relative'>
          <Composer
            draftKey={chatId ?? agent.id}
            placeholder={
              asksQuestions
                ? t('messageInstead')
                : t('messageTo', { name: agent.name })
            }
            // Until the daemon has the chat, a second message has nowhere to go.
            isOnline={isOnline && (!chatId || !!chat)}
            onSend={sendMessage}
            isStopping={
              !!chatId && isRequested(state, chatId, ChatCommand.StopRun)
            }
            onStop={
              activeRun
                ? () =>
                    send(machine.id, {
                      command: ChatCommand.StopRun,
                      data: { runId: activeRun.id },
                    })
                : undefined
            }
          />
        </div>
      </div>
    </div>
  );
};
