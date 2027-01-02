const RELEASE_VERSION = /^\d+\.\d+\.\d+$/;

export type Release = Readonly<{
  version: string;
  /** Скрипт, который ставит именно эту версию. */
  installer: string;
}>;

export const isReleaseVersion = (version: string): boolean =>
  RELEASE_VERSION.test(version);
