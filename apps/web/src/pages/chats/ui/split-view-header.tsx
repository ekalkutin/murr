import { ArrowLeftIcon } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

type Props = {
  title: string;
  backLabel: string;
  onBack: () => void;
};

/** The way back to the list where it does not fit next to the item. */
export const SplitViewHeader: React.FC<Props> = (props) => {
  const { title, backLabel, onBack } = props;

  return (
    <header className='flex h-10 shrink-0 items-center gap-1 border-b border-input px-1.5 @2xl:hidden'>
      <Button
        variant='ghost'
        size='icon-sm'
        className='pointer-coarse:size-9'
        aria-label={backLabel}
        onClick={onBack}
      >
        <ArrowLeftIcon />
      </Button>
      <h2 className='truncate text-sm font-medium'>{title}</h2>
    </header>
  );
};
