import type { ChatDto } from '@murr/contracts/daemon/chats';

import { AvatarMood } from '../../../shared/ui';

import { agentMark, ChatMark } from './chat-status';
import { ConnectionStatus } from './chats-source';
import type { MachineChats } from './machine-chats';

const MOOD_OF: Record<ChatMark, AvatarMood> = {
  [ChatMark.NeedsAnswer]: AvatarMood.Waiting,
  [ChatMark.Broken]: AvatarMood.Failed,
  [ChatMark.Working]: AvatarMood.Working,
  [ChatMark.Unread]: AvatarMood.Responded,
};

/** Follows the mark next to the agent, so that the two never disagree. */
export const agentMood = (
  { connection }: MachineChats,
  chats: ChatDto[],
): AvatarMood => {
  // What the chats say is out of date, and nobody works.
  if (connection.status === ConnectionStatus.Offline) return AvatarMood.Asleep;
  const mark = agentMark(chats);
  return mark ? MOOD_OF[mark] : AvatarMood.Idle;
};
