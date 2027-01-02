import type React from 'react';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatShortTime } from '../lib/format-time';
import type { ListedMemoryFile } from '../model/memory-file';

import { SplitViewRow } from './split-view-row';

type Props = {
  listed: ListedMemoryFile;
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
    <SplitViewRow title={file} isOpen={isOpen} onOpen={onOpen}>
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
    </SplitViewRow>
  );
};
