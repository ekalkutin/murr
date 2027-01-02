import type React from 'react';

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@murr/ui/primitives/popover';

import { useMessages } from '../../../shared/i18n';
import { CommandBlock } from '../../../shared/ui';

type Props = {
  command: string;
  /** The button that opens the command. */
  trigger: React.ReactElement;
  align: 'start' | 'end';
};

export const CommandPopover: React.FC<Props> = (props) => {
  const { command, trigger, align } = props;
  const t = useMessages('machinesPage');

  return (
    <Popover>
      <PopoverTrigger render={trigger} />
      <PopoverContent align={align} className='w-80 max-w-[calc(100vw-2rem)]'>
        <PopoverTitle>{t('runOnMachine')}</PopoverTitle>
        <CommandBlock command={command} copyLabel={t('copy')} />
      </PopoverContent>
    </Popover>
  );
};
