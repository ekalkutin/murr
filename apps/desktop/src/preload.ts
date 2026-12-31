import { contextBridge } from 'electron';

import {
  DESKTOP_BRIDGE_KEY,
  PlatformKind,
  type DesktopApi,
} from '@murr/platform/contracts';

import { version } from '../package.json';

contextBridge.exposeInMainWorld(DESKTOP_BRIDGE_KEY, {
  kind: PlatformKind.Desktop,
  version,
} satisfies DesktopApi);
