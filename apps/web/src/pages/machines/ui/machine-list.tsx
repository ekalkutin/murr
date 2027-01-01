import type React from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { Notice } from '@murr/ui/components/notice';
import { ItemGroup } from '@murr/ui/primitives/item';

import { useMessages } from '../../../shared/i18n';

import { MachineRow } from './machine-row';

type Props = {
  machines: MachineDto[];
  isStale: boolean;
};

export const MachineList: React.FC<Props> = (props) => {
  const { machines, isStale } = props;
  const t = useMessages('machinesPage');

  return (
    <div className='overflow-y-auto px-4 py-6 md:px-6'>
      {isStale && (
        <Notice variant='destructive' className='mx-auto mb-4 max-w-240'>
          {t('refreshFailed')}
        </Notice>
      )}
      <ItemGroup className='mx-auto max-w-240'>
        {machines.map((machine) => (
          <MachineRow key={machine.id} machine={machine} isStale={isStale} />
        ))}
      </ItemGroup>
    </div>
  );
};
