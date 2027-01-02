import { PlusIcon } from 'lucide-react';
import type React from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { Notice } from '@murr/ui/components/notice';
import { Item, ItemGroup } from '@murr/ui/primitives/item';

import { useMessages } from '../../../shared/i18n';

import { MachineRow } from './machine-row';
import { MachineTile } from './machine-tile';

type Props = {
  machines: MachineDto[];
  isStale: boolean;
  onAdd: () => void;
};

export const MachineList: React.FC<Props> = (props) => {
  const { machines, isStale, onAdd } = props;
  const t = useMessages('machinesPage');

  return (
    <div className='overflow-y-auto px-4 py-6 md:px-6'>
      {isStale && (
        <Notice variant='destructive' className='mx-auto mb-4 max-w-180'>
          {t('refreshFailed')}
        </Notice>
      )}
      <ItemGroup className='mx-auto max-w-180 overflow-hidden'>
        {machines.map((machine) => (
          <MachineRow key={machine.id} machine={machine} isStale={isStale} />
        ))}
        <Item role='listitem' className='p-0!'>
          <button
            type='button'
            onClick={onAdd}
            className='-mx-4 flex flex-1 items-center gap-4 px-4 py-2.5 text-[15px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:-outline-offset-2'
          >
            <MachineTile>
              <PlusIcon />
            </MachineTile>
            {t('add')}
          </button>
        </Item>
      </ItemGroup>
    </div>
  );
};
