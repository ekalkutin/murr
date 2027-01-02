import { ArrowDownIcon } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import {
  ActionStatus,
  ChatCommand,
  RunStatus,
  type ChatDto,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScrollerScrollable,
} from '@murr/ui/primitives/message-scroller';

import { useMessages } from '../../../shared/i18n';
import { isWriting, type FeedEntry } from '../model/chat-feed';
import { isRequested, rejectedActions } from '../model/chat-requests';
import { isActive, isUnread } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import { isOnline, type MachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { ActivityRow } from './activity-row';
import { AnswerJump } from './answer-jump';
import { ChatEntry } from './chat-entry';

type Props = {
  agent: ChatAgent;
  machineId: string;
  state: MachineChats;
  chatId: string;
  chat?: ChatDto;
  feed: FeedEntry[];
};

const subscribeToVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};

const useIsPageVisible = (): boolean =>
  useSyncExternalStore(subscribeToVisibility, () => !document.hidden);

const runningAction = (feed: FeedEntry[]): string | undefined => {
  const last = feed.at(-1);
  return last?.kind === 'actions'
    ? last.actions.findLast(({ status }) => status === ActionStatus.Running)
        ?.title
    : undefined;
};

const Feed: React.FC<Props> = (props) => {
  const { agent, machineId, state, chatId, chat, feed } = props;
  const t = useMessages('chats');
  const { send } = useChats();
  const { end: hasMoreBelow } = useMessageScrollerScrollable();
  const isVisible = useIsPageVisible();
  const isLinked = isOnline(state);
  const history = state.histories[chatId];
  const latestPosition = chat?.latestAgentMessagePosition ?? 0;
  const isSeen =
    isVisible &&
    isLinked &&
    !!history &&
    !hasMoreBelow &&
    !!chat &&
    isUnread(chat);

  useEffect(() => {
    if (isSeen)
      send(machineId, {
        command: ChatCommand.MarkRead,
        data: { chatId, position: latestPosition },
      });
  }, [isSeen, latestPosition, chatId, machineId, send]);

  const firstPosition = history?.firstPosition ?? null;
  const loadEarlier = useCallback(
    () =>
      send(machineId, {
        command: ChatCommand.LoadItems,
        data: { chatId, beforePosition: firstPosition },
      }),
    [send, machineId, chatId, firstPosition],
  );

  // What waits for the user may be far above, before many background steps.
  const answerPosition = chat?.needsAnswerPosition ?? null;
  const isAnswerAbove =
    !!history?.hasMore &&
    answerPosition !== null &&
    firstPosition !== null &&
    answerPosition < firstPosition;
  const loadsToAnswer =
    isLinked &&
    isAnswerAbove &&
    !isRequested(state, chatId, ChatCommand.LoadItems) &&
    !rejectedActions(state, chatId).length;
  useEffect(() => {
    if (loadsToAnswer) loadEarlier();
  }, [loadsToAnswer, loadEarlier]);

  const run = chat?.latestRun;
  const isWaiting = run?.status === RunStatus.Waiting;
  const isBusy = isLinked && !!run && isActive(run) && !isWriting(feed);

  return (
    <MessageScroller>
      <MessageScrollerViewport aria-label={t('feed')} preserveScrollOnPrepend>
        <MessageScrollerContent className='mx-auto w-full max-w-chat gap-0 px-3 pt-2 pb-6'>
          {history?.hasMore && (
            <Button
              variant='ghost'
              size='sm'
              className='mx-auto mb-2 rounded-full text-muted-foreground'
              disabled={
                !isLinked || isRequested(state, chatId, ChatCommand.LoadItems)
              }
              onClick={loadEarlier}
            >
              {t('loadEarlier')}
            </Button>
          )}
          {feed.map((entry) => (
            <MessageScrollerItem
              key={entry.id}
              messageId={entry.id}
              className={`empty:hidden ${entry.kind === 'item' && entry.isGrouped ? 'pt-0.5' : 'pt-3'}`}
            >
              <ChatEntry
                entry={entry}
                agentId={agent.id}
                machineId={machineId}
                state={state}
                chatId={chatId}
                chat={chat}
              />
            </MessageScrollerItem>
          ))}
          {isBusy && (
            <MessageScrollerItem messageId='activity' className='pt-3'>
              <ActivityRow
                key={run.id}
                avatar={agent.avatar}
                isWaiting={isWaiting}
                label={
                  isWaiting
                    ? t('waitingForYou')
                    : (runningAction(feed) ?? t('thinking'))
                }
                since={isWaiting ? undefined : run.startedAt}
              />
            </MessageScrollerItem>
          )}
        </MessageScrollerContent>
      </MessageScrollerViewport>
      {answerPosition !== null && (
        <AnswerJump feed={feed} position={answerPosition} />
      )}
      <MessageScrollerButton
        className='rounded-full'
        aria-label={t('toLatest')}
      >
        <ArrowDownIcon />
      </MessageScrollerButton>
    </MessageScroller>
  );
};

export const ChatFeed: React.FC<Props> = (props) => {
  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition='end'>
      <Feed {...props} />
    </MessageScrollerProvider>
  );
};
