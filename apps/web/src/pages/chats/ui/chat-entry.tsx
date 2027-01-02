import { InfoIcon } from 'lucide-react';
import type React from 'react';

import {
  ChatCommand,
  ChatItemKind,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  type ChatDto,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';
import { Marker, MarkerContent } from '@murr/ui/primitives/marker';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatDateTime } from '../lib/format-time';
import { DraftKind, draftName } from '../model/chat-drafts';
import type { FeedEntry, FeedItem } from '../model/chat-feed';
import { isRequested, rejectionText } from '../model/chat-requests';
import { isBroken } from '../model/chat-status';
import { isOnline, type MachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { ActionSteps } from './action-steps';
import { ApprovalCard } from './approval-card';
import { LostNote, QueuedNote, SendingNote } from './delivery-note';
import { MessageBubble } from './message-bubble';
import { QuestionCard } from './question-card';
import { RunOutcome } from './run-outcome';

type Props = {
  entry: FeedEntry;
  agentId: string;
  machineId: string;
  state: MachineChats;
  chatId: string;
  chat?: ChatDto;
};

const PASSING_COMMANDS = [
  ChatCommand.ResendMessage,
  ChatCommand.ContinueRun,
  ChatCommand.SendMessage,
];

export const ChatEntry: React.FC<Props> = (props) => {
  const { entry, agentId, machineId, state, chatId, chat } = props;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const { send, sendHeld, dismissRejection } = useChats();
  const isOffline = !isOnline(state);
  const isPassing =
    isOffline || isRequested(state, chatId, ...PASSING_COMMANDS);

  const renderItem = (item: FeedItem): React.ReactNode => {
    switch (item.kind) {
      case ChatItemKind.Message: {
        if (item.author === MessageAuthor.Agent)
          return item.text ? (
            <MessageBubble
              author={item.author}
              text={item.text}
              at={item.createdAt}
            >
              {item.status === MessageStatus.Unfinished && (
                <p className='px-3 text-[13px] text-muted-foreground'>
                  {t('unfinished')}
                </p>
              )}
            </MessageBubble>
          ) : null;
        const { id: messageId, runId, delivery } = item;
        return (
          <MessageBubble
            author={item.author}
            text={item.text}
            at={item.createdAt}
            isPale={delivery !== MessageDelivery.Delivered}
          >
            {delivery === MessageDelivery.Pending && <QueuedNote />}
            {(delivery === MessageDelivery.Undelivered ||
              delivery === MessageDelivery.Unknown) && (
              <LostNote
                loss={delivery}
                isDisabled={isPassing}
                onResend={() =>
                  send(machineId, {
                    command: ChatCommand.ResendMessage,
                    data: { messageId, runId, delivery },
                  })
                }
              />
            )}
          </MessageBubble>
        );
      }
      case ChatItemKind.Approval:
        return (
          <ApprovalCard
            approval={item}
            isDisabled={
              isOffline ||
              isRequested(state, chatId, ChatCommand.AnswerApproval)
            }
            onAnswer={(optionId) =>
              send(machineId, {
                command: ChatCommand.AnswerApproval,
                data: { approvalId: item.id, optionId },
              })
            }
          />
        );
      case ChatItemKind.QuestionForm:
        return (
          <QuestionCard
            form={item}
            draftName={draftName(DraftKind.Answers, agentId, chatId)}
            isDisabled={
              isOffline ||
              isRequested(state, chatId, ChatCommand.AnswerQuestions)
            }
            onAnswer={(answers) =>
              send(machineId, {
                command: ChatCommand.AnswerQuestions,
                data: { formId: item.id, answers },
              })
            }
          />
        );
      case ChatItemKind.SessionLost:
      case ChatItemKind.WorkStopped:
        return (
          <Marker variant='separator' className='my-2 text-[13px]/5'>
            <MarkerContent className='max-w-[min(75%,420px)] flex-initial!'>
              {t(
                item.kind === ChatItemKind.SessionLost
                  ? 'sessionLost'
                  : 'workStopped',
              )}
            </MarkerContent>
          </Marker>
        );
      case ChatItemKind.Unknown:
        return (
          <p className='flex items-center gap-2 px-3 text-[13px] text-muted-foreground'>
            <InfoIcon aria-hidden className='size-4 shrink-0' />
            {t('unknownItem')}
          </p>
        );
    }
  };

  switch (entry.kind) {
    case 'time':
      return (
        <p className='py-2 text-center text-xs text-muted-foreground'>
          <time dateTime={entry.at}>{formatDateTime(entry.at, locale)}</time>
        </p>
      );
    case 'actions':
      return <ActionSteps actions={entry.actions} />;
    case 'item':
      return renderItem(entry.item);
    case 'outcome': {
      const { run, isLatest } = entry;
      const canContinue = isLatest && isBroken(run) && !chat?.unknownMessageId;
      return (
        <RunOutcome
          run={run}
          isDisabled={isPassing}
          onContinue={
            canContinue
              ? () =>
                  send(machineId, {
                    command: ChatCommand.ContinueRun,
                    data: { runId: run.id },
                  })
              : undefined
          }
        />
      );
    }
    case 'outgoing': {
      const { command, rejection, isHeld, sentAt } = entry.request;
      return (
        <MessageBubble
          author={MessageAuthor.Account}
          text={entry.text}
          at={sentAt}
          isPale
        >
          {rejection ? (
            <div className='flex max-w-chat-bubble flex-col self-end items-end gap-1.5'>
              <p
                role='alert'
                className='px-3 text-right text-[13px]/5 text-destructive'
              >
                {t('notSent', { reason: t(rejectionText(rejection)) })}
              </p>
              <Button
                variant='secondary'
                size='sm'
                className='rounded-full px-3'
                disabled={isOffline}
                onClick={() => {
                  dismissRejection(machineId, command.id);
                  send(machineId, command);
                }}
              >
                {t('sendAgain')}
              </Button>
            </div>
          ) : isHeld ? (
            <LostNote
              loss='unconfirmed'
              isDisabled={isOffline}
              onResend={() => sendHeld(machineId, command.id)}
            />
          ) : (
            <SendingNote />
          )}
        </MessageBubble>
      );
    }
  }
};
