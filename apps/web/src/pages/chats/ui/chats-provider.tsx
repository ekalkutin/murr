import type React from 'react';
import { useEffect, useMemo, useReducer, useState } from 'react';

import {
  ChatCommand,
  CHATS_PROTOCOL_VERSION,
} from '@murr/contracts/daemon/chats';

import {
  ConnectionStatus,
  type ChatAgent,
  type ChatsSource,
} from '../model/chats-source';
import {
  initialMachineChats,
  machineChatsReducer,
  type MachineChats,
  type MachineChatsAction,
} from '../model/machine-chats';
import { ChatsContext, type Chats, type NewCommand } from '../model/use-chats';

type Props = {
  source: ChatsSource;
  agents: ChatAgent[];
  children: React.ReactNode;
};

type Machines = Record<string, MachineChats>;

const machinesReducer = (
  machines: Machines,
  { machineId, action }: { machineId: string; action: MachineChatsAction },
): Machines => ({
  ...machines,
  [machineId]: machineChatsReducer(
    machines[machineId] ?? initialMachineChats,
    action,
  ),
});

export const ChatsProvider: React.FC<Props> = (props) => {
  const { source, agents, children } = props;
  const [machines, dispatch] = useReducer(machinesReducer, {});
  const [drafts] = useState(() => new Map<string, string>());

  const actions = useMemo(
    () => ({
      send: (machineId: string, data: NewCommand) => {
        const command = { ...data, id: crypto.randomUUID() };
        dispatch({
          machineId,
          action: {
            type: 'command-sent',
            command,
            sentAt: new Date().toISOString(),
          },
        });
        source.send(machineId, command);
      },
      dismissRejection: (machineId: string, commandId: string) =>
        dispatch({
          machineId,
          action: { type: 'rejection-dismissed', commandId },
        }),
      reconnect: source.reconnect,
      openChatsKey: source.openChatsKey,
    }),
    [source],
  );

  useEffect(() => {
    const machineIds = new Set(
      agents.flatMap(({ machine }) => (machine ? [machine.id] : [])),
    );
    const disconnects = [...machineIds].map((machineId) =>
      source.connect(machineId, {
        onConnection: (connection) => {
          dispatch({
            machineId,
            action: { type: 'connection-changed', connection },
          });
          if (connection.status === ConnectionStatus.Online)
            actions.send(machineId, {
              command: ChatCommand.Subscribe,
              data: { protocolVersion: CHATS_PROTOCOL_VERSION, cursor: null },
            });
        },
        onEvent: (event) =>
          dispatch({ machineId, action: { type: 'event-received', event } }),
      }),
    );
    return () => disconnects.forEach((disconnect) => disconnect());
  }, [source, agents, actions]);

  const chats: Chats = useMemo(
    () => ({ agents, machines, drafts, ...actions }),
    [agents, machines, drafts, actions],
  );

  return <ChatsContext value={chats}>{children}</ChatsContext>;
};
