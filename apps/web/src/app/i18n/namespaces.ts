import { appUpdateNamespaces } from '../../features/app-update';
import { themeSwitchNamespaces } from '../../features/theme-switch';
import { agentsNamespaces } from '../../pages/agents';
import { authNamespaces } from '../../pages/auth';
import { errorPageNamespaces } from '../../pages/error';
import { machinesNamespaces } from '../../pages/machines';
import { settingsNamespaces } from '../../pages/settings';
import { errorNamespaces } from '../../shared/errors';
import type { InferMessages } from '../../shared/i18n';
import { shellNamespaces } from '../shell';

export const namespaces = {
  ...errorNamespaces,
  ...appUpdateNamespaces,
  ...themeSwitchNamespaces,
  ...authNamespaces,
  ...shellNamespaces,
  ...agentsNamespaces,
  ...machinesNamespaces,
  ...settingsNamespaces,
  ...errorPageNamespaces,
};

export type AppMessages = InferMessages<typeof namespaces>;
