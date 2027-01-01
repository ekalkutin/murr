import { PlusIcon } from 'lucide-react';
import type React from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { Page } from '../../../shared/ui';
import { usePairing } from '../model/use-pairing';

import { MachineList } from './machine-list';
import { NoMachines } from './no-machines';
import { PairingDialog } from './pairing-dialog';

type Props = {
  workspaceId: string;
  machines: MachineDto[];
};

export const WorkspaceMachines: React.FC<Props> = (props) => {
  const { machines, workspaceId } = props;
  const pairing = usePairing(workspaceId, machines);
  const t = useMessages('machinesPage');
  const isEmpty = machines.length === 0;

  return (
    <Page
      title={t('title')}
      actions={
        !isEmpty && (
          <Button variant='secondary' onClick={pairing.open}>
            <PlusIcon />
            {t('add')}
          </Button>
        )
      }
    >
      {isEmpty ? (
        <NoMachines onAdd={pairing.open} />
      ) : (
        <MachineList machines={machines} />
      )}
      <PairingDialog pairing={pairing} />
    </Page>
  );
};
