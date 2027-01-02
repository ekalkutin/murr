import type React from 'react';

import { maxMemorySizeOf, memorySizeOf } from '@murr/contracts/daemon/chats';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { isTooLarge } from '../model/memory-file';

const KILOBYTE = 1024;
/** Before this there is nothing to worry about. */
const SHOWN_FROM = 0.8;

type Props = {
  file: string;
  text: string;
};

export const MemorySize: React.FC<Props> = (props) => {
  const { file, text } = props;
  const t = useMessages('agentMemory');
  const { locale } = useLanguage();
  const size = memorySizeOf(text);
  const limit = maxMemorySizeOf(file);
  if (size < limit * SHOWN_FROM) return null;

  const isOver = isTooLarge(file, text);
  const values = {
    // Rounded up, or a text over the limit would look as if it fits.
    size: (Math.ceil((size / KILOBYTE) * 10) / 10).toLocaleString(locale),
    limit: limit / KILOBYTE,
  };

  return (
    <span
      role={isOver ? 'alert' : undefined}
      className={`tabular-nums ${isOver ? 'text-destructive' : ''}`}
    >
      {t(isOver ? 'tooLarge' : 'size', values)}
    </span>
  );
};
