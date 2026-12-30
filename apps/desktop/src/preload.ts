import { contextBridge } from 'electron';

import {
  DESKTOP_BRIDGE_KEY,
  PlatformKind,
  type DesktopApi,
} from '@murr/platform/contracts';

contextBridge.exposeInMainWorld(DESKTOP_BRIDGE_KEY, {
  kind: PlatformKind.Desktop,
} satisfies DesktopApi);
