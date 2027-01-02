import type React from 'react';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatShortTime } from '../lib/format-time';
import type { ListedMemoryFile } from '../model/memory-file';

type Props = {
  listed: ListedMemoryFile;
  /** On a narrow screen nothing is open next to the list. */
  isOpen: boolean;
  isUnsaved: boolean;
  onOpen: () => void;
};

export const MemoryFileRow: React.FC<Props> = (props) => {
  const { listed, isOpen, isUnsaved, onOpen } = props;
  const { file, updatedAt } = listed;
  const t = useMessages('agentMemory');
  const { locale } = useLanguage();

  return (
    <button
      type='button'
      aria-current={isOpen || undefined}
      onClick={onOpen}
      className={`flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left transition-colors duration-fast pointer-coarse:h-11 focus-visible:-outline-offset-1 ${isOpen ? '@2xl:bg-chat-selected @2xl:[--muted-foreground:var(--chat-selected-muted)] @max-2xl:hover:bg-control' : 'hover:bg-control'}`}
    >
      <span className='min-w-0 flex-1 truncate text-[15px]/5' title={file}>
        {file}
      </span>
      {isUnsaved && (
        <span className='size-1.5 shrink-0 rounded-full bg-chat-accent'>
          <span className='sr-only'>{t('unsaved')}</span>
        </span>
      )}
      {updatedAt && (
        <span className='shrink-0 text-[13px] text-muted-foreground tabular-nums'>
          {formatShortTime(updatedAt, locale)}
        </span>
      )}
    </button>
  );
};
