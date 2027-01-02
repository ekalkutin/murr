import React from 'react';

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@murr/ui/primitives/popover';

import { useMessages } from '../../../shared/i18n';

import { HintTrigger } from './hint-trigger';

export const UpdateWaitingHint: React.FC = () => {
  const [isOpen, setIsOpen] = React.useState(false);
  const detailsId = React.useId();
  const t = useMessages('machinesPage');

  const openFromKeyboard = (event: React.FocusEvent) => {
    if (event.currentTarget.matches(':focus-visible')) setIsOpen(true);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        openOnHover
        aria-describedby={detailsId}
        onFocus={openFromKeyboard}
        render={<HintTrigger>{t('updateWaiting')}</HintTrigger>}
      />
      <span id={detailsId} hidden>
        {t('updateWaitingDetails')}
      </span>
      <PopoverContent
        align='start'
        initialFocus={false}
        finalFocus={false}
        className='w-60 max-w-[calc(100vw-2rem)]'
      >
        <PopoverTitle className='font-normal'>
          {t('updateWaitingDetails')}
        </PopoverTitle>
      </PopoverContent>
    </Popover>
  );
};
