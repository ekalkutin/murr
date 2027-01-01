import type React from 'react';
import { useEffect, useEffectEvent } from 'react';
import { useDispatch } from 'react-redux';

import type { DockWindowApi } from '@murr/platform';

import {
  AgentDock,
  agentDockSlice,
  DockMessageKind,
  postDockMessage,
  subscribeToDockMessages,
} from '../features/agent-dock';

type Props = { api: DockWindowApi };

/** Everything the transparent window above other apps shows. */
export const DockWindow: React.FC<Props> = (props) => {
  const { api } = props;
  const dispatch = useDispatch();

  const openChat = useEffectEvent((agentId: string) => {
    dispatch(agentDockSlice.actions.chatOpened(agentId));
    api.focus();
  });
  useEffect(
    () =>
      subscribeToDockMessages((message) => {
        if (message.kind === DockMessageKind.OpenChat)
          openChat(message.agentId);
      }),
    [],
  );

  return (
    <AgentDock
      overlay={api}
      onNavigate={(route) => {
        postDockMessage({ kind: DockMessageKind.Navigate, route });
        api.showMainWindow();
      }}
    />
  );
};
