import { useEffect, useState } from 'react';

import {
  PlatformKind,
  usePlatform,
  type UpdaterApi,
  type UpdaterState,
} from '@murr/platform';

/** Returns null in the browser and in builds that cannot update themselves. */
export const useUpdater = (): {
  updater: UpdaterApi;
  state: UpdaterState;
} | null => {
  const platform = usePlatform();
  const updater =
    platform.kind === PlatformKind.Desktop ? platform.updater : undefined;
  const [state, setState] = useState<UpdaterState | null>(null);

  useEffect(() => {
    if (!updater) return;
    let changed = false;
    const unsubscribe = updater.subscribe((next) => {
      changed = true;
      setState(next);
    });
    void updater.getState().then((initial) => {
      if (!changed) setState(initial);
    });
    return unsubscribe;
  }, [updater]);

  return updater && state ? { updater, state } : null;
};
