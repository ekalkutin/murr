import type { Store } from '@reduxjs/toolkit';

import {
  agentDockSlice,
  selectDockPreferences,
  type AgentDockState,
} from './agent-dock-slice';
import {
  DOCK_STORAGE_KEY,
  readDockPreferences,
  saveDockPreferences,
} from './dock-storage';

type DockState = { [agentDockSlice.reducerPath]: AgentDockState };

/** Saves the preferences and shares them between the app windows. */
export const syncDockPreferences = (store: Store<DockState>) => {
  let saved = selectDockPreferences(store.getState());

  store.subscribe(() => {
    const preferences = selectDockPreferences(store.getState());
    if (preferences === saved) return;
    saved = preferences;
    saveDockPreferences(preferences);
  });

  window.addEventListener('storage', ({ key }) => {
    if (key !== DOCK_STORAGE_KEY && key !== null) return;
    store.dispatch(
      agentDockSlice.actions.preferencesChanged(readDockPreferences()),
    );
  });
};
