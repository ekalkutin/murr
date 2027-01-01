import type { DockApi, DockWindowApi, Screenshot } from './dock';
import type { UpdaterApi } from './updater';

export const PlatformKind = {
  Browser: 'browser',
  Desktop: 'desktop',
} as const;

export interface DesktopApi {
  readonly kind: typeof PlatformKind.Desktop;
  /** Missing when this build cannot update itself. */
  readonly updater?: UpdaterApi;
  /** Missing when this system cannot show the dock above other apps. */
  readonly dock?: DockApi;
  /** Present only inside the dock window. */
  readonly dockWindow?: DockWindowApi;
  captureScreen(): Promise<Screenshot>;
}

export type Platform =
  DesktopApi | { readonly kind: typeof PlatformKind.Browser };
