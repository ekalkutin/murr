import type { DesktopApi } from './platform';

export const DESKTOP_BRIDGE_KEY = 'murr';

declare global {
  interface Window {
    readonly [DESKTOP_BRIDGE_KEY]?: DesktopApi;
  }
}
