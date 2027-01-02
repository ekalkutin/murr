import { appUpdateNamespaces } from '../../features/app-update';
import { agentsNamespaces } from '../../pages/agents';
import { authNamespaces } from '../../pages/auth';
import { chatsNamespaces } from '../../pages/chats';
import { errorPageNamespaces } from '../../pages/error';
import { machinesNamespaces } from '../../pages/machines';
import { settingsNamespaces } from '../../pages/settings';
import { errorNamespaces } from '../../shared/errors';
import type { InferMessages } from '../../shared/i18n';
import { shellNamespaces } from '../shell';

export const namespaces = {
  ...errorNamespaces,
  ...appUpdateNamespaces,
  ...authNamespaces,
  ...shellNamespaces,
  ...agentsNamespaces,
  ...chatsNamespaces,
  ...machinesNamespaces,
  ...settingsNamespaces,
  ...errorPageNamespaces,
};

export type AppMessages = InferMessages<typeof namespaces>;
