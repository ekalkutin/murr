export const UpdaterChannel = {
  GetState: 'updater:get-state',
  StateChanged: 'updater:state-changed',
  Check: 'updater:check',
  SetAutomaticChecks: 'updater:set-automatic-checks',
  Install: 'updater:install',
} as const;

export const DockChannel = {
  Place: 'dock:place',
  SetPointerInside: 'dock:set-pointer-inside',
  MoveTo: 'dock:move-to',
  Focus: 'dock:focus',
  ShowMainWindow: 'dock:show-main-window',
  StartScreenAsk: 'dock:start-screen-ask',
  RevealScreenAsk: 'dock:reveal-screen-ask',
  EndScreenAsk: 'dock:end-screen-ask',
} as const;

export const CAPTURE_SCREEN_CHANNEL = 'screen:capture';

/** Tells the preload script that Main can show the dock above other apps. */
export const DOCK_ARGUMENT = '--murr-dock';

/** Tells the preload script that it runs inside the dock window. */
export const DOCK_WINDOW_ARGUMENT = '--murr-dock-window';

/** Tells the preload script that Main has registered the updater handlers. */
export const UPDATER_ARGUMENT = '--murr-updater';
