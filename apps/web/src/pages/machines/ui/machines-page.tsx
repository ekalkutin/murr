import { skipToken } from '@reduxjs/toolkit/query';
import type React from 'react';

import { Spinner } from '@murr/ui/primitives/spinner';

import { useGetWorkspacesQuery } from '../../../shared/api';
import { useMessages } from '../../../shared/i18n';
import { Page } from '../../../shared/ui';
import { useGetMachinesQuery } from '../api/machines-api';

import { WorkspaceMachines } from './workspace-machines';

const POLLING_INTERVAL_MS = 3000;

export const MachinesPage: React.FC = () => {
  const t = useMessages('machinesPage');
  const { data: workspaces, isError: workspacesFailed } =
    useGetWorkspacesQuery();
  const workspaceId = workspaces?.[0]?.id;
  const { data: machines, isError: machinesFailed } = useGetMachinesQuery(
    workspaceId ? { workspaceId } : skipToken,
    { pollingInterval: POLLING_INTERVAL_MS, refetchOnMountOrArgChange: true },
  );

  if (workspaceId && machines)
    return <WorkspaceMachines workspaceId={workspaceId} machines={machines} />;

  return (
    <Page title={t('title')}>
      {workspacesFailed || machinesFailed ? (
        <p role='alert' className='m-auto p-6 text-sm text-destructive'>
          {t('loadFailed')}
        </p>
      ) : (
        <Spinner className='m-auto' />
      )}
    </Page>
  );
};
