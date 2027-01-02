import { ArrowUpIcon, SquareIcon } from 'lucide-react';
import type React from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { ChatsLimits } from '@murr/contracts/daemon/chats';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from '@murr/ui/primitives/input-group';

import { useMessages } from '../../../shared/i18n';
import { useMediaQuery } from '../../../shared/lib';
import { isComposing } from '../lib/composition';
import { TOUCH_SCREEN } from '../lib/screen-queries';
import { useChats } from '../model/use-chats';

type Props = {
  draftKey: string;
  label?: string;
  placeholder: string;
  sendLabel?: string;
  /** Stands before the text, in the same line. */
  startAction?: React.ReactNode;
  /** Where the focus is from the start. Never on a touch screen. */
  takesFocus?: boolean;
  isOnline: boolean;
  onSend: (text: string) => void;
  /** Only while the agent works. */
  onStop?: () => void;
  isStopping: boolean;
};

const ONE_LINE_HEIGHT = 40;
const ROUND_BUTTON =
  'size-7 rounded-full pointer-coarse:size-9 disabled:bg-control-active disabled:text-muted-foreground disabled:opacity-100';

export const Composer: React.FC<Props> = (props) => {
  const { draftKey, placeholder, isOnline, onSend, onStop, isStopping } = props;
  const t = useMessages('chats');
  const { label = t('message'), sendLabel = t('send'), startAction } = props;
  const { takesFocus = true } = props;
  const [takesFocusAtFirst] = useState(takesFocus);
  const { drafts } = useChats();
  const isTouch = useMediaQuery(TOUCH_SCREEN);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(() => drafts.get(draftKey) ?? '');
  const [isTall, setIsTall] = useState(false);
  const isTooLong = text.length > ChatsLimits.messageMaxLength;
  const isEmpty = text.trim() === '';
  const canSend = isOnline && !isEmpty && !isTooLong;

  useEffect(() => {
    // On a phone the keyboard would cover the chat.
    if (takesFocusAtFirst && !window.matchMedia(TOUCH_SCREEN).matches)
      textareaRef.current?.focus();
  }, [takesFocusAtFirst]);

  // Not every browser has `field-sizing`.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const height = textarea.scrollHeight;
    textarea.style.height = `${height}px`;
    setIsTall(height > ONE_LINE_HEIGHT);
  }, [text]);

  const change = (next: string) => {
    setText(next);
    if (next) drafts.set(draftKey, next);
    else drafts.delete(draftKey);
  };

  const send = () => {
    if (!canSend) return;
    onSend(text);
    change('');
    // The button that was pressed may become disabled.
    if (!isTouch) textareaRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || isTouch) return;
    if (isComposing(event.nativeEvent)) return;
    event.preventDefault();
    send();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {isTooLong && (
        <p role='alert' className='px-4 pb-1.5 text-[13px] text-destructive'>
          {t('tooLong')}
        </p>
      )}
      <InputGroup
        className={`min-h-12 items-end! border-input! bg-control! p-0 opacity-100! ring-0! transition-[border-color,border-radius] has-[textarea:focus-visible]:border-dim-foreground! ${isTall ? 'rounded-xl!' : 'rounded-composer!'}`}
      >
        {startAction && (
          <InputGroupAddon
            align='inline-start'
            className='ml-0! p-2.25! pr-0! pointer-coarse:p-1.25! pointer-coarse:pr-0!'
          >
            {startAction}
          </InputGroupAddon>
        )}
        <InputGroupTextarea
          ref={textareaRef}
          value={text}
          onChange={(event) => change(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          aria-label={label}
          aria-invalid={isTooLong}
          placeholder={placeholder}
          enterKeyHint={isTouch ? 'enter' : 'send'}
          className={`max-h-[33dvh] my-0.75 min-h-10 py-2.5 pr-2 placeholder:truncate text-[15px]/5! outline-none! max-md:text-base/5! ${startAction ? 'pl-2 max-md:pr-0 max-md:pl-1' : 'pl-4'}`}
        />
        <InputGroupAddon
          align='inline-end'
          className='mr-0! p-2.25! pl-0! pointer-coarse:p-1.25! pointer-coarse:pl-0!'
        >
          {onStop && isEmpty ? (
            <InputGroupButton
              variant='default'
              size='icon-sm'
              className={ROUND_BUTTON}
              aria-label={t('stop')}
              disabled={!isOnline || isStopping}
              onClick={onStop}
            >
              <SquareIcon className='size-3! fill-current' />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              type='submit'
              variant='default'
              size='icon-sm'
              className={ROUND_BUTTON}
              aria-label={sendLabel}
              disabled={!isOnline || isTooLong || (!!startAction && isEmpty)}
            >
              <ArrowUpIcon />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
};
