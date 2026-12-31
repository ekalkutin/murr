import { appUpdateNamespaces } from '../../features/app-update';
import { loginNamespaces } from '../../pages/login';
import type { InferMessages } from '../../shared/i18n';

export const namespaces = {
  ...appUpdateNamespaces,
  ...loginNamespaces,
};

export type AppMessages = InferMessages<typeof namespaces>;
