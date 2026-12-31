import { appUpdateNamespaces } from '../../features/app-update';
import { themeSwitchNamespaces } from '../../features/theme-switch';
import { authNamespaces } from '../../pages/auth';
import { errorPageNamespaces } from '../../pages/error';
import { homeNamespaces } from '../../pages/home';
import type { InferMessages } from '../../shared/i18n';

export const namespaces = {
  ...appUpdateNamespaces,
  ...themeSwitchNamespaces,
  ...authNamespaces,
  ...homeNamespaces,
  ...errorPageNamespaces,
};

export type AppMessages = InferMessages<typeof namespaces>;
