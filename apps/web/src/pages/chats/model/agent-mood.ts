import type { ChatDto } from '@murr/contracts/daemon/chats';

import { AvatarMood } from '../../../shared/ui';

import { agentMark, ChatMark } from './chat-status';
import type { MachineChats } from './machine-chats';

const MOOD_OF: Record<ChatMark, AvatarMood> = {
  [ChatMark.NeedsAnswer]: AvatarMood.Waiting,
  [ChatMark.Broken]: AvatarMood.Failed,
  [ChatMark.Working]: AvatarMood.Working,
  [ChatMark.Unread]: AvatarMood.Responded,
};

/** Follows the mark next to the agent, so that the two never disagree. */
export const agentMood = (
  state: MachineChats,
  chats: ChatDto[],
): AvatarMood => {
  if (state.isConnectionLost) return AvatarMood.Asleep;
  const mark = agentMark(state, chats);
  return mark ? MOOD_OF[mark] : AvatarMood.Idle;
};
