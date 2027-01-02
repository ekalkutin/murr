import { PlusIcon } from 'lucide-react';
import type React from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { Notice } from '@murr/ui/components/notice';
import { Item, ItemGroup } from '@murr/ui/primitives/item';

import { useMessages } from '../../../shared/i18n';

import { MachineCard } from './machine-card';
import { RowTile } from './row-tile';

type Props = {
  machines: MachineDto[];
  isStale: boolean;
  onAdd: () => void;
};

export const MachineList: React.FC<Props> = (props) => {
  const { machines, isStale, onAdd } = props;
  const t = useMessages('machinesPage');

  return (
    <div className='overflow-y-auto px-4 py-6 select-none md:px-6'>
      {isStale && (
        <Notice variant='destructive' className='mx-auto mb-4 max-w-180'>
          {t('refreshFailed')}
        </Notice>
      )}
      <div className='mx-auto flex max-w-180 flex-col gap-4'>
        {machines.map((machine) => (
          <MachineCard key={machine.id} machine={machine} isStale={isStale} />
        ))}
        <ItemGroup className='overflow-hidden'>
          <Item role='listitem' className='p-0!'>
            <button
              type='button'
              onClick={onAdd}
              className='-mx-4 flex flex-1 items-center gap-4 px-4 py-2.5 text-[15px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:-outline-offset-2'
            >
              <RowTile>
                <PlusIcon />
              </RowTile>
              {t('add')}
            </button>
          </Item>
        </ItemGroup>
      </div>
    </div>
  );
};
