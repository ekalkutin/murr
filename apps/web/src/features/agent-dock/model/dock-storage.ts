import { z } from 'zod';

import { DockEdge } from '@murr/platform';

export const DOCK_STORAGE_KEY = 'murr-agent-dock';

export const DockPlace = { Screen: 'screen', Window: 'window' } as const;
export type DockPlace = (typeof DockPlace)[keyof typeof DockPlace];

const dockPreferencesSchema = z.object({
  enabled: z.boolean(),
  /** Used only where the dock can float above other apps. */
  place: z.enum(DockPlace),
  edge: z.enum(DockEdge),
  autoHide: z.boolean(),
  /** Place along the edge: 0 is the top, 1 is the bottom. */
  offset: z.number().min(0).max(1),
  seats: z.array(z.string()),
});
export type DockPreferences = z.infer<typeof dockPreferencesSchema>;

const defaultPreferences: DockPreferences = {
  enabled: true,
  place: DockPlace.Screen,
  edge: DockEdge.Right,
  autoHide: false,
  offset: 0.5,
  seats: ['lyra', 'ruby', 'ember', 'vera', 'nyx'],
};

export const readDockPreferences = (): DockPreferences => {
  try {
    return dockPreferencesSchema.parse(
      JSON.parse(localStorage.getItem(DOCK_STORAGE_KEY) ?? ''),
    );
  } catch {
    return defaultPreferences;
  }
};

export const saveDockPreferences = (preferences: DockPreferences) => {
  try {
    localStorage.setItem(DOCK_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Keep the preferences for this session.
  }
};
