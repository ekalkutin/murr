import type React from 'react';

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@murr/ui/primitives/popover';

import { useMessages } from '../../../shared/i18n';

import { CommandBlock } from './command-block';

type Props = {
  command: string;
};

export const CommandHint: React.FC<Props> = (props) => {
  const { command } = props;
  const t = useMessages('machinesPage');

  return (
    <Popover>
      <PopoverTrigger className='rounded-sm text-foreground underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-current'>
        {t('howToFix')}
      </PopoverTrigger>
      <PopoverContent align='start' className='w-80 max-w-[calc(100vw-2rem)]'>
        <PopoverTitle>{t('runOnMachine')}</PopoverTitle>
        <CommandBlock command={command} />
      </PopoverContent>
    </Popover>
  );
};
