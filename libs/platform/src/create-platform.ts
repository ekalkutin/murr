import { PlatformKind, type Platform } from './contracts';

export const createPlatform = (): Platform =>
  window.murr ?? { kind: PlatformKind.Browser };
