import type React from 'react';
import { useState } from 'react';

import {
  createAgentSchema,
  PermissionMode,
} from '@murr/contracts/server/agents';
import type { MachineDto } from '@murr/contracts/server/machines';

import { useGetMachinesQuery } from '../../../shared/api';
import { useMessages } from '../../../shared/i18n';
import { PendingPage } from '../../../shared/ui';
import { useCreateAgentMutation } from '../api/agents-api';
import { randomAvatar } from '../model/avatar-presets';
import { defaultRuntimeId, withUsableRuntimes } from '../model/usable-runtimes';

import { AgentForm } from './agent-form';

type FormProps = {
  machines: MachineDto[];
};

const NewAgentForm: React.FC<FormProps> = (props) => {
  const { machines } = props;
  const t = useMessages('agentForm');
  const [createAgent] = useCreateAgentMutation();
  const [defaultValues] = useState(() => ({
    name: '',
    description: '',
    instructions: '',
    avatar: randomAvatar(),
    runtimeId: defaultRuntimeId(machines),
    permissionMode: PermissionMode.Ask,
    folders: [],
  }));

  return (
    <AgentForm
      title={t('newTitle')}
      submitLabel={t('create')}
      schema={createAgentSchema}
      defaultValues={defaultValues}
      machines={machines}
      onSubmit={(agent) => createAgent(agent).unwrap()}
      isSubmitDisabled={machines.length === 0}
      hasTemplates
    />
  );
};

export const NewAgentPage: React.FC = () => {
  const t = useMessages('agentForm');
  const { data: machines, error } = useGetMachinesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  if (!machines) return <PendingPage title={t('newTitle')} error={error} />;

  return <NewAgentForm machines={withUsableRuntimes(machines)} />;
};
