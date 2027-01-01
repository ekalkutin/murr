import type React from 'react';

import { Notice } from '@murr/ui/components/notice';
import { Spinner } from '@murr/ui/primitives/spinner';

import { errorKey, useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { Page } from '../../../shared/ui';
import { useGetMachinesQuery } from '../api/machines-api';

import { MachinesContent } from './machines-content';

const POLLING_INTERVAL_MS = 3000;

export const MachinesPage: React.FC = () => {
  const t = useMessages('machinesPage');
  const errorText = useErrorText();
  // Unlike `isError`, the error stays while the next poll is running.
  const { data: machines, error } = useGetMachinesQuery(undefined, {
    pollingInterval: POLLING_INTERVAL_MS,
    refetchOnMountOrArgChange: true,
  });

  if (machines)
    return <MachinesContent machines={machines} isStale={!!error} />;

  return (
    <Page title={t('title')}>
      {error ? (
        <div className='px-4 py-6 md:px-6'>
          <Notice variant='destructive' className='mx-auto max-w-240'>
            {errorText({ message: errorKey(error) })}
          </Notice>
        </div>
      ) : (
        <Spinner className='m-auto' />
      )}
    </Page>
  );
};
