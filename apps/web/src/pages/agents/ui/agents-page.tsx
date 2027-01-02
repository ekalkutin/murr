import type React from 'react';

import { useGetAgentsQuery } from '../../../shared/api';
import { useMessages } from '../../../shared/i18n';
import { Page, PendingPage } from '../../../shared/ui';

import { AgentList } from './agent-list';
import { NoAgents } from './no-agents';

export const AgentsPage: React.FC = () => {
  const t = useMessages('agentsPage');
  const { data: agents, error } = useGetAgentsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  if (!agents) return <PendingPage title={t('title')} error={error} />;

  return (
    <Page title={t('title')}>
      {agents.length === 0 ? (
        <NoAgents />
      ) : (
        <AgentList agents={agents} isStale={!!error} />
      )}
    </Page>
  );
};
