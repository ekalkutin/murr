import { ChatCommand, type ChatDto } from '@murr/contracts/daemon/chats';

import { isRequested } from './chat-requests';
import { isArchivable, isArchived } from './chat-status';
import type { ChatAgent } from './chats-source';
import { isOnline, type MachineChats } from './machine-chats';
import { useChats } from './use-chats';

type Result = {
  archive: (chat: ChatDto) => void;
  /** Does nothing for a chat that is not archived. */
  restore: (chat: ChatDto) => void;
  canArchive: (chat: ChatDto) => boolean;
  canRestore: (chat: ChatDto) => boolean;
};

export const useArchive = (agent: ChatAgent, state: MachineChats): Result => {
  const { send } = useChats();
  const { machine } = agent;
  const canChange = ({ id }: ChatDto): boolean =>
    isOnline(state) &&
    !isRequested(state, id, ChatCommand.ArchiveChat, ChatCommand.RestoreChat);
  const canRestore = (chat: ChatDto): boolean =>
    isArchived(chat) && canChange(chat);

  return {
    archive: ({ id }) => {
      if (machine)
        send(machine.id, {
          command: ChatCommand.ArchiveChat,
          data: { chatId: id },
        });
    },
    restore: (chat) => {
      if (machine && canRestore(chat))
        send(machine.id, {
          command: ChatCommand.RestoreChat,
          data: { chatId: chat.id },
        });
    },
    canArchive: (chat) => isArchivable(chat, agent) && canChange(chat),
    canRestore,
  };
};
