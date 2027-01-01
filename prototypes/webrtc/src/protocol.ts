export type Signal =
  | { type: 'description'; sdpType: 'offer' | 'answer'; sdp: string }
  | { type: 'candidate'; candidate: string; mid: string };

export type RoutedSignal = { clientId: string; signal: Signal };

export type JournalEvent = {
  seq: number;
  author: 'account' | 'agent';
  text: string;
  commandId?: string;
};

export type ClientMessage =
  | { type: 'hello'; lastSeq: number }
  | { type: 'send'; commandId: string; text: string; replies: number }
  | { type: 'ping'; sentAt: number };

export type DaemonMessage =
  | { type: 'event'; event: JournalEvent }
  | { type: 'delta'; text: string }
  | { type: 'pong'; sentAt: number; daemonMemoryMb: number };

export const FILE_CHANNEL_PREFIX = 'file:';
