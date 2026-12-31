import type { UpdaterApi } from './updater';

export const PlatformKind = {
  Browser: 'browser',
  Desktop: 'desktop',
} as const;

export interface DesktopApi {
  readonly kind: typeof PlatformKind.Desktop;
  /** Missing when this build cannot update itself. */
  readonly updater?: UpdaterApi;
}

export type Platform =
  DesktopApi | { readonly kind: typeof PlatformKind.Browser };
