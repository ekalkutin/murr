import { FolderIcon, XIcon } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

type Props = {
  name: string;
  note: string;
  /** In full, because a long one is cut in the row. */
  path?: string;
  isHighlighted?: boolean;
  onRemove?: () => void;
};

export const FolderRow: React.FC<Props> = (props) => {
  const { name, note, path, isHighlighted = false, onRemove } = props;
  const t = useMessages('agentForm');

  return (
    <li
      title={path}
      className={`flex min-h-12 items-center gap-2 py-1.5 pr-1.5 pl-3 transition-colors motion-reduce:transition-none ${isHighlighted ? 'bg-accent' : ''}`}
    >
      <FolderIcon aria-hidden className='size-4 shrink-0 text-description' />
      <span className='grid min-w-0 flex-1 text-[13px]/5'>
        <span className='truncate font-medium'>{name}</span>
        <span className='truncate text-muted-foreground'>{note}</span>
      </span>
      {onRemove && (
        <Button
          variant='ghost'
          size='icon-sm'
          aria-label={t('removeFolder', { name })}
          onClick={onRemove}
          className='text-muted-foreground pointer-coarse:size-11'
        >
          <XIcon />
        </Button>
      )}
    </li>
  );
};
