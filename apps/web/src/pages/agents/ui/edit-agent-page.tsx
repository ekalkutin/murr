import type React from 'react';
import { Navigate, useParams } from 'react-router';

import { updateAgentSchema } from '@murr/contracts/server/agents';

import { useGetMachinesQuery } from '../../../entities/machine';
import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { PendingPage } from '../../../shared/ui';
import { useGetAgentsQuery, useUpdateAgentMutation } from '../api/agents-api';
import { withUsableRuntimes } from '../model/usable-runtimes';

import { AgentForm } from './agent-form';

export const EditAgentPage: React.FC = () => {
  const { agentId } = useParams();
  const t = useMessages('agentForm');
  const agents = useGetAgentsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const machines = useGetMachinesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [updateAgent] = useUpdateAgentMutation();
  const agent = agents.data?.find(({ id }) => id === agentId);

  if (agents.isSuccess && !agents.isFetching && !agent)
    return <Navigate to={Routes.Agents} replace />;
  if (!agent || !machines.data)
    return (
      <PendingPage
        title={t('editTitle')}
        error={agents.error ?? machines.error}
      />
    );

  const { id, ...defaultValues } = agent;

  return (
    <AgentForm
      key={id}
      title={t('editTitle')}
      submitLabel={t('save')}
      schema={updateAgentSchema}
      defaultValues={defaultValues}
      machines={withUsableRuntimes(machines.data, agent.runtimeId)}
      onSubmit={(changes) => updateAgent({ id, ...changes }).unwrap()}
    />
  );
};
