import type React from 'react';

import { useGetMachinesQuery } from '../../../entities/machine';
import { useMessages } from '../../../shared/i18n';
import { PendingPage } from '../../../shared/ui';

import { MachinesContent } from './machines-content';

const POLLING_INTERVAL_MS = 3000;

export const MachinesPage: React.FC = () => {
  const t = useMessages('machinesPage');
  // Unlike `isError`, the error stays while the next poll is running.
  const { data: machines, error } = useGetMachinesQuery(undefined, {
    pollingInterval: POLLING_INTERVAL_MS,
    refetchOnMountOrArgChange: true,
  });

  if (machines)
    return <MachinesContent machines={machines} isStale={!!error} />;

  return <PendingPage title={t('title')} error={error} />;
};
