import { useEffect } from 'react';

import { ChatCommand, type ChatDto } from '@murr/contracts/daemon/chats';

import { isRequested, rejectedActions } from './chat-requests';
import { ConnectionStatus } from './chats-source';
import type { MachineChats } from './machine-chats';
import { useChats } from './use-chats';

/** Loads the last page of a chat once. */
export const useLatestItems = (
  state: MachineChats,
  machineId: string | undefined,
  chat: ChatDto | undefined,
): void => {
  const { send } = useChats();
  const chatId = chat?.id;
  const isNeeded =
    !!chatId &&
    state.connection.status === ConnectionStatus.Online &&
    !state.histories[chatId] &&
    !isRequested(state, chatId, ChatCommand.LoadItems) &&
    !rejectedActions(state, chatId).some(
      ({ command }) => command.command === ChatCommand.LoadItems,
    );

  useEffect(() => {
    if (isNeeded && machineId && chatId)
      send(machineId, {
        command: ChatCommand.LoadItems,
        data: { chatId, beforePosition: null },
      });
  }, [isNeeded, machineId, chatId, send]);
};
