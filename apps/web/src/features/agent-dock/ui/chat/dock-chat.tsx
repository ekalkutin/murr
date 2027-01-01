import { nanoid } from '@reduxjs/toolkit';
import type React from 'react';
import { useDispatch } from 'react-redux';

import { FrostedDropdownMenuContent } from '@murr/ui/components/frosted-menu';
import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import {
  AgentAvatar,
  agentsSlice,
  AgentStatus,
  useSendMessage,
  type Agent,
  type AgentChat,
} from '../../../../entities/agent';
import { useMessages } from '../../../../shared/i18n';
import { DockIcon } from '../../../../shared/ui/dock-icons';
import { agentMoods } from '../../lib/agent-moods';
import { AgentMenuItems, type AgentActions } from '../agent-menu-items';
import { RoundButton } from '../round-button';

import { ChatComposer } from './chat-composer';
import { ChatLog } from './chat-log';
import styles from './chat.module.css';
import { ThreadMenu } from './thread-menu';

const { draftChanged, threadOpened, threadStarted } = agentsSlice.actions;

type Props = {
  agent: Agent;
  chat: AgentChat;
  open: boolean;
  pinned: boolean;
  actions: AgentActions;
  onPinnedChange: (pinned: boolean) => void;
  onClose: () => void;
};

export const DockChat: React.FC<Props> = (props) => {
  const { agent, chat, open, pinned, actions } = props;
  const { onPinnedChange, onClose } = props;
  const t = useMessages('agentDock');
  const dispatch = useDispatch();
  const sendMessage = useSendMessage();

  const agentId = agent.id;
  const thread = chat.threads.find(({ id }) => id === chat.openThreadId);
  if (!thread) return null;

  const working = chat.status === AgentStatus.Working;
  const waiting = chat.status === AgentStatus.Waiting;
  const threadId = thread.id;
  const text = thread.draft.trim();

  const startThread = () =>
    dispatch(
      threadStarted({
        agentId,
        threadId: nanoid(),
        title: t('numberedChat', { number: chat.threads.length + 1 }),
      }),
    );

  return (
    <div className={styles.chat}>
      <header className='flex items-center gap-2 pt-3 pr-3 pb-2 pl-4'>
        <AgentAvatar agent={agent} mood={agentMoods[chat.status]} size={34} />
        <div className='flex min-w-0 flex-1 flex-col'>
          <strong className='truncate text-[14px]/4.5 font-semibold'>
            {agent.name}
          </strong>
          <ThreadMenu
            threads={chat.threads}
            openThread={thread}
            onOpen={(id) => dispatch(threadOpened({ agentId, threadId: id }))}
            onStart={startThread}
          />
        </div>
        <RoundButton
          label={t(pinned ? 'closeOnLeave' : 'keepOpen')}
          onClick={() => onPinnedChange(!pinned)}
        >
          <DockIcon name={pinned ? 'pin-off' : 'pin'} />
        </RoundButton>
        <DropdownMenu>
          <DropdownMenuTrigger render={<RoundButton label={t('more')} />}>
            <DockIcon name='ellipsis' />
          </DropdownMenuTrigger>
          <FrostedDropdownMenuContent align='end' sideOffset={4}>
            <AgentMenuItems menu='dropdown' actions={actions} />
          </FrostedDropdownMenuContent>
        </DropdownMenu>
        <RoundButton label={t('close')} onClick={onClose}>
          <DockIcon name='x' />
        </RoundButton>
      </header>
      <ChatLog
        key={threadId}
        agentName={agent.name}
        messages={thread.messages}
        writing={working}
      />
      {waiting && (
        <div
          role='status'
          className='mx-3 flex items-center gap-2 rounded-xl bg-control p-2 pl-3 text-[13px]'
        >
          <DockIcon
            name='message-circle-question-mark'
            className='size-3.5 shrink-0 text-(--dock-muted)'
          />
          <span className='min-w-0 flex-1'>{t('waiting')}</span>
          <Button
            variant='secondary'
            size='sm'
            className='h-8 rounded-lg bg-(--dock-control-hover) px-3 text-[13px] hover:bg-(--dock-control-active)'
            onClick={actions.openInMain}
          >
            {t('answer')}
          </Button>
        </div>
      )}
      <ChatComposer
        className='mx-3 mt-2 mb-3'
        placeholder={t('message', { name: agent.name })}
        draft={thread.draft}
        canSend={text !== '' && !working}
        focused={open}
        onDraftChange={(draft) =>
          dispatch(draftChanged({ agentId, threadId, draft }))
        }
        onSend={() => void sendMessage(agentId, threadId, text)}
      />
    </div>
  );
};
