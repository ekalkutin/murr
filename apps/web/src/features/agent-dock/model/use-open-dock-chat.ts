import { useDispatch } from 'react-redux';

import { agentDockSlice } from './agent-dock-slice';
import { DockMessageKind, postDockMessage } from './dock-messages';
import { useDockOverlay } from './use-dock-overlay';

export const useOpenDockChat = () => {
  const dispatch = useDispatch();
  const overlay = useDockOverlay();

  return (agentId: string) => {
    if (overlay) postDockMessage({ kind: DockMessageKind.OpenChat, agentId });
    else dispatch(agentDockSlice.actions.chatOpened(agentId));
  };
};
