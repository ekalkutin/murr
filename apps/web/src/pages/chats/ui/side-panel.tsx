import { XIcon } from 'lucide-react';
import type React from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { Link, useNavigate } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { isComposing } from '../lib/composition';

import { listedChatElementId } from './all-chats-list';

/** Escape belongs to these while the focus is inside. */
const POPUPS =
  '[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=combobox]';

type Props = {
  chatId: string;
  label: string;
  title: string;
  mark?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

/** Stands next to the list of all chats, or over it on a narrow screen. */
export const SidePanel: React.FC<Props> = (props) => {
  const { chatId, label, title, mark, actions, children } = props;
  const t = useMessages('chats');
  const navigate = useNavigate();
  const panelRef = useRef<HTMLElement>(null);

  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || isComposing(event))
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

  useEffect(() => {
    const panel = panelRef.current;
    // The composer inside may have taken the focus already.
    if (!panel?.contains(document.activeElement)) panel?.focus();
    // The row may have moved to another section by the time the panel closes.
    return () => document.getElementById(listedChatElementId(chatId))?.focus();
  }, [chatId]);

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={label}
      className='flex h-full min-w-0 animate-chat-panel flex-col bg-background outline-none'
    >
      <header className='flex h-10 shrink-0 items-center gap-2 border-b border-input pr-1.5 pl-3'>
        {mark}
        <h2
          title={title}
          className='min-w-0 flex-1 truncate text-sm font-medium'
        >
          {title}
        </h2>
        {actions}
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
      {children}
    </aside>
  );
};
