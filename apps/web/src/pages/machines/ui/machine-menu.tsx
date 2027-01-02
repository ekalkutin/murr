import { EllipsisIcon, UnplugIcon } from 'lucide-react';
import React, { useState } from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { useMessages } from '../../../shared/i18n';

import { UnpairDialog } from './unpair-dialog';

type Props = {
  machine: MachineDto;
};

export const MachineMenu: React.FC<Props> = (props) => {
  const { machine } = props;
  const [isUnpairing, setIsUnpairing] = useState(false);
  const t = useMessages('machinesPage');

  return (
    <React.Fragment>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='ghost'
              size='icon'
              className='-mr-2 text-muted-foreground'
              aria-label={t('actions', { name: machine.name })}
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-auto min-w-40'>
          <DropdownMenuItem
            variant='destructive'
            onClick={() => setIsUnpairing(true)}
          >
            <UnplugIcon className='text-destructive!' />
            {t('unpair')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <UnpairDialog
        machine={machine}
        isOpen={isUnpairing}
        setIsOpen={setIsUnpairing}
      />
    </React.Fragment>
  );
};
