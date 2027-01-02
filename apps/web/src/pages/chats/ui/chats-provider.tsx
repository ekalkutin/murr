import React, {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { dropLostDrafts } from '../model/chat-drafts';
import type { ChatMachine, ChatsSource } from '../model/chats-source';
import { ConnectedMachines } from '../model/connected-machines';
import { dropUnsentOfLostAgents } from '../model/unsent-messages';
import { ChatsContext, type Chats } from '../model/use-chats';

type Props = {
  source: ChatsSource;
  children: React.ReactNode;
};

type OpenLinkProps = {
  connected: ConnectedMachines;
  machine: ChatMachine;
  connect: ChatsSource['connect'];
};

/** Keeps the link while the machine has agents, whatever else changes. */
const OpenLink: React.FC<OpenLinkProps> = (props) => {
  const { connected, machine, connect } = props;
  const { id, publicKey } = machine;
  useEffect(
    () => connected.connect({ id, publicKey }, connect),
    [connected, id, publicKey, connect],
  );
  return null;
};

export const ChatsProvider: React.FC<Props> = (props) => {
  const { source, children } = props;
  const { agents, hasFailed, retry, storage, connect } = source;
  const [connected] = useState(() => new ConnectedMachines(storage));
  const machines = useSyncExternalStore(connected.subscribe, connected.get);
  const agentMachines = new Map(
    agents?.flatMap(({ machine }) => (machine ? [[machine.id, machine]] : [])),
  );
  const loadedMachines = Object.keys(machines)
    .filter((id) => machines[id]!.isLoaded)
    .join();

  useEffect(() => {
    if (!agents) return;
    dropLostDrafts(storage, agents, connected.get());
    dropUnsentOfLostAgents(storage, agents);
  }, [storage, agents, connected, loadedMachines]);

  const chats: Chats = useMemo(
    () => ({
      agents,
      hasFailed,
      retry,
      storage,
      machines,
      send: connected.send,
      sendHeld: connected.sendHeld,
      askMachine: connected.askMachine,
      watchMcpServers: connected.watchMcpServers,
      dismissRejection: connected.dismissRejection,
      reconnect: connected.reconnect,
    }),
    [agents, hasFailed, retry, storage, machines, connected],
  );

  return (
    <React.Fragment>
      {[...agentMachines.values()].map((machine) => (
        <OpenLink
          key={machine.id}
          connected={connected}
          machine={machine}
          connect={connect}
        />
      ))}
      <ChatsContext value={chats}>{children}</ChatsContext>
    </React.Fragment>
  );
};
