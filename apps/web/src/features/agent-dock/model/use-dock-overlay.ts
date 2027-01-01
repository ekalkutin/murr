import { useSelector } from 'react-redux';

import { PlatformKind, usePlatform } from '@murr/platform';

import { selectDockPreferences } from './agent-dock-slice';
import { DockPlace } from './dock-storage';

/** Controls of the dock above other apps, or null while it is in the window. */
export const useDockOverlay = () => {
  const platform = usePlatform();
  const { place } = useSelector(selectDockPreferences);
  if (platform.kind !== PlatformKind.Desktop || place !== DockPlace.Screen)
    return null;
  return platform.dock ?? null;
};
