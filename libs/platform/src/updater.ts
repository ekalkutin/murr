export const UpdateStatusKind = {
  Idle: 'idle',
  Checking: 'checking',
  UpToDate: 'up-to-date',
  Downloading: 'downloading',
  Ready: 'ready',
  Error: 'error',
} as const;

export type UpdateStatus =
  | {
      readonly kind:
        | typeof UpdateStatusKind.Idle
        | typeof UpdateStatusKind.Checking
        | typeof UpdateStatusKind.UpToDate
        | typeof UpdateStatusKind.Error;
    }
  | {
      readonly kind: typeof UpdateStatusKind.Downloading;
      readonly version: string;
      readonly percent: number;
    }
  | { readonly kind: typeof UpdateStatusKind.Ready; readonly version: string };

export interface UpdaterState {
  readonly currentVersion: string;
  readonly automaticChecks: boolean;
  readonly status: UpdateStatus;
}

export interface UpdaterApi {
  getState(): Promise<UpdaterState>;
  /** Returns a function that removes the listener. */
  subscribe(listener: (state: UpdaterState) => void): () => void;
  check(): Promise<void>;
  setAutomaticChecks(enabled: boolean): Promise<void>;
  /** Quits the app, installs the downloaded version and starts it. */
  install(): Promise<void>;
}
