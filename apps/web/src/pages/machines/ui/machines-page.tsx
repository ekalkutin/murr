import type React from 'react';

import { Spinner } from '@murr/ui/primitives/spinner';

import { useMessages } from '../../../shared/i18n';
import { Page } from '../../../shared/ui';
import { useGetMachinesQuery } from '../api/machines-api';

import { MachinesContent } from './machines-content';

const POLLING_INTERVAL_MS = 3000;

export const MachinesPage: React.FC = () => {
  const t = useMessages('machinesPage');
  const { data: machines, isError } = useGetMachinesQuery(undefined, {
    pollingInterval: POLLING_INTERVAL_MS,
    refetchOnMountOrArgChange: true,
  });

  if (machines) return <MachinesContent machines={machines} />;

  return (
    <Page title={t('title')}>
      {isError ? (
        <p role='alert' className='m-auto p-6 text-sm text-destructive'>
          {t('loadFailed')}
        </p>
      ) : (
        <Spinner className='m-auto' />
      )}
    </Page>
  );
};
