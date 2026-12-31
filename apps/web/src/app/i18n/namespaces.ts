import { appUpdateNamespaces } from '../../features/app-update';
import { themeSwitchNamespaces } from '../../features/theme-switch';
import { authNamespaces } from '../../pages/auth';
import { homeNamespaces } from '../../pages/home';
import { unavailableNamespaces } from '../../pages/unavailable';
import { errorNamespaces } from '../../shared/errors';
import type { InferMessages } from '../../shared/i18n';

export const namespaces = {
  ...errorNamespaces,
  ...appUpdateNamespaces,
  ...themeSwitchNamespaces,
  ...authNamespaces,
  ...homeNamespaces,
  ...unavailableNamespaces,
};

export type AppMessages = InferMessages<typeof namespaces>;
