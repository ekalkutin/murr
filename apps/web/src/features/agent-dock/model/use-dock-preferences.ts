import { useDispatch, useSelector } from 'react-redux';

import { agentDockSlice, selectDockPreferences } from './agent-dock-slice';
import type { DockPreferences } from './dock-storage';

export const useDockPreferences = () => {
  const dispatch = useDispatch();
  const preferences = useSelector(selectDockPreferences);

  return {
    preferences,
    updatePreferences: (changes: Partial<DockPreferences>) => {
      dispatch(agentDockSlice.actions.preferencesChanged(changes));
    },
  };
};
