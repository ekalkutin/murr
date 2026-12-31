export const PlatformKind = {
  Browser: 'browser',
  Desktop: 'desktop',
} as const;

export const DESKTOP_BRIDGE_KEY = 'murr';

export interface DesktopApi {
  readonly kind: typeof PlatformKind.Desktop;
  readonly version: string;
}

export type Platform =
  DesktopApi | { readonly kind: typeof PlatformKind.Browser };

declare global {
  interface Window {
    readonly [DESKTOP_BRIDGE_KEY]?: DesktopApi;
  }
}
