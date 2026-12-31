import { loginNamespaces } from '../../pages/login';
import type { InferMessages } from '../../shared/i18n';

export const namespaces = {
  ...loginNamespaces,
};

export type AppMessages = InferMessages<typeof namespaces>;
