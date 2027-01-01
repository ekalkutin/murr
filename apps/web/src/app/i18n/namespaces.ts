import { agentDockNamespaces } from '../../features/agent-dock';
import { appUpdateNamespaces } from '../../features/app-update';
import { themeSwitchNamespaces } from '../../features/theme-switch';
import { agentsNamespaces } from '../../pages/agents';
import { authNamespaces } from '../../pages/auth';
import { computersNamespaces } from '../../pages/computers';
import { errorPageNamespaces } from '../../pages/error';
import { settingsNamespaces } from '../../pages/settings';
import { errorNamespaces } from '../../shared/errors';
import type { InferMessages } from '../../shared/i18n';
import { shellNamespaces } from '../shell';

export const namespaces = {
  ...errorNamespaces,
  ...agentDockNamespaces,
  ...appUpdateNamespaces,
  ...themeSwitchNamespaces,
  ...authNamespaces,
  ...shellNamespaces,
  ...agentsNamespaces,
  ...computersNamespaces,
  ...settingsNamespaces,
  ...errorPageNamespaces,
};

export type AppMessages = InferMessages<typeof namespaces>;
