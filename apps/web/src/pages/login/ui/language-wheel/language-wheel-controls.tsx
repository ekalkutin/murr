import { ChevronDown, ChevronUp } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

type Props = {
  previousLabel: string;
  nextLabel: string;
  onMove: (step: number) => void;
};

export const LanguageWheelControls: React.FC<Props> = (props) => {
  const { previousLabel, nextLabel, onMove } = props;

  return (
    <div className='absolute right-0 flex flex-col gap-1 pointer-coarse:-right-1.5 pointer-coarse:gap-0 text-muted-foreground'>
      <Button
        variant='ghost'
        size='icon'
        className='size-8 cursor-pointer rounded-lg transition-colors pointer-coarse:size-11'
        aria-label={previousLabel}
        onClick={() => onMove(-1)}
      >
        <ChevronUp className='size-5' />
      </Button>
      <Button
        variant='ghost'
        size='icon'
        className='size-8 cursor-pointer rounded-lg transition-colors pointer-coarse:size-11'
        aria-label={nextLabel}
        onClick={() => onMove(1)}
      >
        <ChevronDown className='size-5' />
      </Button>
    </div>
  );
};
