import type React from 'react';
import { useEffect, useEffectEvent } from 'react';
import { useNavigate } from 'react-router';

import { DockEdge } from '@murr/platform';

import {
  AgentDock,
  DockMessageKind,
  subscribeToDockMessages,
  useDockOverlay,
  useDockPreferences,
} from '../../features/agent-dock';
import type { Route } from '../../shared/config';

export const WorkspaceDock: React.FC = () => {
  const navigate = useNavigate();
  const overlay = useDockOverlay();
  const { enabled, edge, offset } = useDockPreferences().preferences;
  const openRoute = useEffectEvent((route: Route) => void navigate(route));

  useEffect(
    () => overlay?.place({ visible: enabled, edge, offset }),
    [overlay, enabled, edge, offset],
  );
  useEffect(() => {
    if (!overlay) return;
    return () =>
      overlay.place({ visible: false, edge: DockEdge.Right, offset: 0 });
  }, [overlay]);
  useEffect(
    () =>
      subscribeToDockMessages((message) => {
        if (message.kind === DockMessageKind.Navigate) openRoute(message.route);
      }),
    [],
  );

  if (overlay) return null;
  return <AgentDock onNavigate={(route) => void navigate(route)} />;
};
