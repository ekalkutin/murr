export const UpdaterChannel = {
  GetState: 'updater:get-state',
  StateChanged: 'updater:state-changed',
  Check: 'updater:check',
  SetAutomaticChecks: 'updater:set-automatic-checks',
  Install: 'updater:install',
} as const;

/** Tells the preload script that Main has registered the updater handlers. */
export const UPDATER_ARGUMENT = '--murr-updater';
