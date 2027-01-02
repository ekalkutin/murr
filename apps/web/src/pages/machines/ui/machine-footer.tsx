import React, { useState } from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { MurrMark } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { useMessages } from '../../../shared/i18n';

import { UnpairDialog } from './unpair-dialog';

type Props = {
  machine: MachineDto;
};

export const MachineFooter: React.FC<Props> = (props) => {
  const { machine } = props;
  const [isUnpairing, setIsUnpairing] = useState(false);
  const t = useMessages('machinesPage');

  return (
    <React.Fragment>
      <Item size='sm' className='gap-x-4!'>
        <ItemMedia className='w-9 translate-y-0! self-center!'>
          <MurrMark className='size-4.5' />
        </ItemMedia>
        <ItemContent className='min-w-min! flex-1!'>
          <ItemTitle className='flex-wrap items-baseline gap-x-2 gap-y-0'>
            Murr
            <span className='text-[13px] text-muted-foreground tabular-nums'>
              {machine.version}
            </span>
          </ItemTitle>
        </ItemContent>
        <ItemActions className='-me-2.5 ms-auto flex-wrap justify-end gap-1'>
          <Button
            variant='ghost'
            size='sm'
            onClick={() => setIsUnpairing(true)}
            className='text-muted-foreground hover:text-destructive'
          >
            {t('unpair')}
          </Button>
        </ItemActions>
      </Item>
      <UnpairDialog
        machine={machine}
        isOpen={isUnpairing}
        setIsOpen={setIsUnpairing}
      />
    </React.Fragment>
  );
};
