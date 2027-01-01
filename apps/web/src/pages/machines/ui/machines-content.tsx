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
  machines: MachineDto[];
  /** The last update failed, so the statuses may be wrong. */
  isStale: boolean;
};

export const MachinesContent: React.FC<Props> = (props) => {
  const { machines, isStale } = props;
  const pairing = usePairing(machines);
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
        <MachineList machines={machines} isStale={isStale} />
      )}
      <PairingDialog pairing={pairing} />
    </Page>
  );
};
