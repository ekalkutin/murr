import type { AppMessages } from './namespaces';

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: AppMessages;
    strictKeyChecks: true;
  }
}
