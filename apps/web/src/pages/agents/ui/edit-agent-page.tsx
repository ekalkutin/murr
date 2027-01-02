import type React from 'react';
import { useState } from 'react';
import { Navigate, useParams } from 'react-router';

import {
  updateAgentSchema,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';

import { useGetMachinesQuery } from '../../../shared/api';
import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { PendingPage } from '../../../shared/ui';
import { useGetAgentsQuery, useUpdateAgentMutation } from '../api/agents-api';
import { findRuntime, withUsableRuntimes } from '../model/usable-runtimes';

import { AgentForm } from './agent-form';

export const EditAgentPage: React.FC = () => {
  const { agentId } = useParams();
  const [openedAt] = useState(Date.now);
  const t = useMessages('agentForm');
  const agents = useGetAgentsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const { data: machines, error: machinesError } = useGetMachinesQuery(
    undefined,
    { refetchOnMountOrArgChange: true },
  );
  const [updateAgent] = useUpdateAgentMutation();
  const agent = agents.data?.find(({ id }) => id === agentId);

  // The form reads its defaults once and saves the whole agent, so a cached
  // one would overwrite what was changed in another window.
  const isFresh = (agents.fulfilledTimeStamp ?? 0) >= openedAt;

  if (isFresh && !agent) return <Navigate to={Routes.Agents} replace />;
  if (!isFresh || !agent || !machines)
    return (
      <PendingPage
        title={t('editTitle')}
        error={agents.error ?? machinesError}
      />
    );

  const { id, ...defaultValues } = agent;
  const save = (changes: UpdateAgentDto) => {
    // The machine may have been unpaired while the form was open.
    const isRuntimeKnown = findRuntime(machines, changes.runtimeId);

    return updateAgent({
      ...changes,
      id,
      runtimeId: isRuntimeKnown ? changes.runtimeId : null,
    }).unwrap();
  };

  return (
    <AgentForm
      key={id}
      title={t('editTitle')}
      submitLabel={t('save')}
      schema={updateAgentSchema}
      defaultValues={defaultValues}
      machines={withUsableRuntimes(machines, agent.runtimeId)}
      onSubmit={save}
      isExisting
    />
  );
};
