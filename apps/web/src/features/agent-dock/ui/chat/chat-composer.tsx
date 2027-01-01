import type React from 'react';
import { useEffect } from 'react';

import { useMessages } from '../../../../shared/i18n';
import { DockIcon } from '../../../../shared/ui/dock-icons';
import { useComposerResize } from '../../model/use-composer-resize';
import { RoundButton } from '../round-button';

import styles from './chat.module.css';

const inactive = 'disabled:opacity-42';

type Props = {
  placeholder: string;
  draft: string;
  canSend: boolean;
  focused: boolean;
  /** Goes before the buttons. */
  actions?: React.ReactNode;
  className?: string;
  onDraftChange: (draft: string) => void;
  onSend: () => void;
};

export const ChatComposer: React.FC<Props> = (props) => {
  const { placeholder, draft, canSend, focused, actions } = props;
  const { className = '', onDraftChange, onSend } = props;
  const t = useMessages('agentDock');
  const { form, input } = useComposerResize(draft);

  useEffect(() => {
    if (focused) input.current?.focus({ preventScroll: true });
  }, [focused, input]);

  return (
    <form
      ref={form}
      className={`${styles.composer} ${className}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend();
      }}
    >
      <textarea
        ref={input}
        rows={1}
        value={draft}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key !== 'Enter' ||
            event.shiftKey ||
            event.nativeEvent.isComposing
          )
            return;
          event.preventDefault();
          if (canSend) onSend();
        }}
      />
      <div className='flex items-center gap-1.5'>
        {actions}
        <RoundButton
          label={t('voice')}
          disabled
          className={`size-7 bg-(--dock-hover) ${inactive}`}
        >
          <DockIcon name='mic' />
        </RoundButton>
        <RoundButton
          type='submit'
          label={t('send')}
          disabled={!canSend}
          className={`size-7 bg-foreground text-(--dock-canvas) hover:bg-[color-mix(in_srgb,var(--foreground)_84%,var(--dock-canvas))]! hover:text-(--dock-canvas) ${inactive}`}
        >
          <DockIcon name='arrow-up' />
        </RoundButton>
      </div>
    </form>
  );
};
