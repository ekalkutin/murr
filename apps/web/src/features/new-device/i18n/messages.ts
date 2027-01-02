import type { NamespaceRegistry } from '../../../shared/i18n';

export const newDeviceNamespaces = {
  newDevice: {
    en: () => import('./new-device.en'),
    ru: () => import('./new-device.ru'),
  },
} satisfies NamespaceRegistry;
