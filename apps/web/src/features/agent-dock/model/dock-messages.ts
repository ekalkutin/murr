import type { Route } from '../../../shared/config';

const CHANNEL = 'murr-agent-dock';

export const DockMessageKind = {
  OpenChat: 'open-chat',
  Navigate: 'navigate',
} as const;

type DockMessage =
  | { kind: typeof DockMessageKind.OpenChat; agentId: string }
  | { kind: typeof DockMessageKind.Navigate; route: Route };

/** The main window and the dock window have separate stores. */
export const postDockMessage = (message: DockMessage) => {
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(message);
  channel.close();
};

export const subscribeToDockMessages = (
  listener: (message: DockMessage) => void,
) => {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<DockMessage>) => listener(data);
  return () => channel.close();
};
