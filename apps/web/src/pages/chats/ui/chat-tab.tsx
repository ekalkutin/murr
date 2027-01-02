import { XIcon, type LucideIcon } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router';

import {
  ContextMenu,
  ContextMenuTrigger,
} from '@murr/ui/primitives/context-menu';

import { useMessages } from '../../../shared/i18n';
import { IconPress, iconPress } from '../lib/icon-press';
import type { ChatMark } from '../model/chat-status';

import { MarkBadge } from './mark-badge';
import { TabShape } from './tab-shape';

type Props = {
  path: string;
  title: string;
  icon: LucideIcon;
  /** Takes the place of the icon. */
  mark?: ChatMark | null;
  isOpen: boolean;
  onClose: () => void;
  /** Opens on a right click. */
  menu?: React.ReactNode;
};

const MIDDLE_BUTTON = 1;
const TAB = 'group/tab relative isolate flex w-35 min-w-24 shrink items-center';

export const ChatTab: React.FC<Props> = (props) => {
  const { path, title, icon: Icon, mark, isOpen, onClose, menu } = props;
  const t = useMessages('chats');
  const navigate = useNavigate();
  const openedAt = useRef(0);

  useEffect(() => {
    if (isOpen) openedAt.current = performance.now();
  }, [isOpen]);

  const content = (
    <React.Fragment>
      {isOpen && <TabShape />}
      <NavLink
        to={path}
        title={title}
        onAuxClick={(event) => {
          if (event.button !== MIDDLE_BUTTON) return;
          event.preventDefault();
          onClose();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Delete') onClose();
        }}
        className='flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md pr-2 pl-1.5 text-sm text-chat-quiet transition-colors duration-fast not-aria-[current=page]:hover:bg-control-hover hover:text-foreground focus-visible:-outline-offset-1 aria-[current=page]:text-foreground'
      >
        <span
          className={`grid w-5 shrink-0 place-items-center pointer-fine:group-focus-within/tab:invisible pointer-fine:group-hover/tab:invisible ${isOpen ? 'any-pointer-coarse:invisible' : ''}`}
        >
          {mark ? (
            <MarkBadge mark={mark} />
          ) : (
            <Icon aria-hidden className='size-3.5' />
          )}
        </span>
        <span className='truncate'>{title}</span>
      </NavLink>
      <button
        type='button'
        aria-label={t('closeTab', { title })}
        onClick={({ nativeEvent }) => {
          const press = iconPress({
            isTouch:
              nativeEvent instanceof PointerEvent &&
              nativeEvent.pointerType === 'touch',
            isOpen,
            openForMs: performance.now() - openedAt.current,
          });
          if (press === IconPress.Close) onClose();
          if (press === IconPress.Open) void navigate(path);
        }}
        // Without a pointer to hover, a hidden button would close the tab by surprise.
        className={`absolute left-2 grid size-4 place-items-center rounded-full opacity-0 transition-opacity group-focus-within/tab:opacity-100 group-hover/tab:opacity-100 hover:bg-chat-selected ${isOpen ? 'any-pointer-coarse:opacity-100 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5' : 'pointer-coarse:hidden'}`}
      >
        <XIcon aria-hidden className='size-3' />
      </button>
    </React.Fragment>
  );

  if (!menu) return <li className={TAB}>{content}</li>;
  return (
    <ContextMenu>
      <ContextMenuTrigger render={<li className={TAB} />}>
        {content}
      </ContextMenuTrigger>
      {menu}
    </ContextMenu>
  );
};
