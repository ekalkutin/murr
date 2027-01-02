import { MessageSquareIcon, XIcon } from 'lucide-react';
import type React from 'react';
import { useEffect, useEffectEvent } from 'react';
import { generatePath, Link, useNavigate } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import type { ListedChat } from '../model/all-chats';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';

import { listedChatElementId } from './all-chats-list';
import { Chat } from './chat';
import { STATUS_VIEWS } from './listed-status-view';
import { ProgressMark } from './progress-mark';

/** Escape belongs to these while the focus is inside. */
const POPUPS =
  '[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=combobox]';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
  chatId: string;
  /** Missing while chats load and after the chat is deleted. */
  chat?: ListedChat;
};

/** A thread next to the list of all threads. */
export const ChatPanel: React.FC<Props> = (props) => {
  const { agent, machine, state, chatId, chat } = props;
  const t = useMessages('chats');
  const navigate = useNavigate();
  const title = chat?.title ?? agent.name;

  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing)
      return;
    if (event.target instanceof Element && event.target.closest(POPUPS)) return;
    event.preventDefault();
    void navigate(Routes.AllChats);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => closeOnEscape(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  // The row may have moved to another section by the time the panel closes.
  useEffect(
    () => () => document.getElementById(listedChatElementId(chatId))?.focus(),
    [chatId],
  );

  return (
    <aside
      aria-label={t('chatPanel', { title })}
      className='flex h-full min-w-0 animate-chat-panel flex-col bg-background'
    >
      <header className='flex h-10 shrink-0 items-center gap-2 border-b border-input pr-1.5 pl-3'>
        {chat && <ProgressMark progress={STATUS_VIEWS[chat.status].progress} />}
        <h2
          title={title}
          className='min-w-0 flex-1 truncate text-sm font-medium'
        >
          {title}
        </h2>
        <Button
          variant='ghost'
          size='icon-sm'
          className='text-navigation'
          aria-label={t('openInChats')}
          title={t('openInChats')}
          nativeButton={false}
          render={
            <Link
              to={generatePath(Routes.Chat, { agentId: agent.id, chatId })}
            />
          }
        >
          <MessageSquareIcon />
        </Button>
        <Button
          variant='ghost'
          size='icon-sm'
          className='text-navigation'
          aria-label={t('closePanel')}
          title={t('closePanel')}
          nativeButton={false}
          render={<Link to={Routes.AllChats} />}
        >
          <XIcon />
        </Button>
      </header>
      <Chat
        key={chatId}
        agent={agent}
        machine={machine}
        state={state}
        chatId={chatId}
      />
    </aside>
  );
};
