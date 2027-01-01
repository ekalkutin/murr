import type React from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { ItemGroup } from '@murr/ui/primitives/item';

import { MachineRow } from './machine-row';

type Props = {
  machines: MachineDto[];
};

export const MachineList: React.FC<Props> = (props) => {
  const { machines } = props;

  return (
    <div className='overflow-y-auto px-4 py-6 md:px-6'>
      <ItemGroup className='mx-auto max-w-240'>
        {machines.map((machine) => (
          <MachineRow key={machine.id} machine={machine} />
        ))}
      </ItemGroup>
    </div>
  );
};
