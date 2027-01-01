export { agentDockNamespaces } from './i18n/messages';
export { agentDockSlice } from './model/agent-dock-slice';
export {
  DockMessageKind,
  postDockMessage,
  subscribeToDockMessages,
} from './model/dock-messages';
export { DockPlace } from './model/dock-storage';
export { syncDockPreferences } from './model/sync-dock-preferences';
export { useDockOverlay } from './model/use-dock-overlay';
export { useOpenDockChat } from './model/use-open-dock-chat';
export { useDockPreferences } from './model/use-dock-preferences';
export { AgentDock } from './ui/agent-dock';
