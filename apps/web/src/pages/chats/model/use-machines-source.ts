import { useCallback, useMemo } from 'react';

import { mainChatIdOf } from '@murr/contracts/daemon/chats';
import type { AgentDto } from '@murr/contracts/server/agents';
import type { MachineDto } from '@murr/contracts/server/machines';
import {
  ChatsClient,
  createDeviceStore,
  createLinkServer,
  dialMachine,
  LinkProblem,
  LinkStatus,
  watchPage,
} from '@murr/link/client';

import { useGetAgentsQuery, useGetMachinesQuery } from '../../../shared/api';
import {
  AccountStorage,
  useAccount,
  useGetAccountQuery,
  useSignOut,
} from '../../../shared/session';

import type { ChatAgent, ChatsSource } from './chats-source';

/** Nobody tells the page what another device has changed. */
const LIVE = {
  refetchOnFocus: true,
  refetchOnReconnect: true,
  refetchOnMountOrArgChange: true,
};

/** Signing out on all devices also revokes them. */
const LOST_SESSION: ReadonlySet<LinkProblem> = new Set([
  LinkProblem.SignedOut,
  LinkProblem.DeviceRefused,
]);

const toChatAgents = (
  agents: AgentDto[],
  machines: MachineDto[],
): ChatAgent[] =>
  agents.map(({ id, name, description, avatar, runtimeId }) => ({
    id,
    name,
    description,
    avatar,
    mainChatId: mainChatIdOf(id),
    machine:
      machines.find(({ runtimes }) =>
        runtimes.some((runtime) => runtime.id === runtimeId),
      ) ?? null,
  }));

const connectorOf = (
  accountId: string,
  onSignedOut: () => void,
): ChatsSource['connect'] => {
  const server = createLinkServer();
  const store = createDeviceStore();

  return (machine, { onState, onEvent }) => {
    const client = new ChatsClient(
      (signal) => dialMachine({ server, store, accountId, machine }, signal),
      {
        onState: (link) => {
          onState(link);
          if (
            link.status === LinkStatus.Offline &&
            LOST_SESSION.has(link.failure.problem)
          )
            onSignedOut();
        },
        onEvent,
      },
    );
    const stopWatching = watchPage(client);
    client.start();
    return {
      send: (command) => client.send(command),
      forget: (commandId) => client.forget(commandId),
      reconnect: client.retry,
      close: () => {
        stopWatching();
        client.stop();
      },
    };
  };
};

/** Agents from the server and their chats straight from the machines. */
export const useMachinesSource = (): ChatsSource => {
  const { id: accountId } = useAccount();
  const { refetch: checkSession } = useGetAccountQuery();
  const { isLoading: isSigningOut } = useSignOut();
  const agents = useGetAgentsQuery(undefined, LIVE);
  const machines = useGetMachinesQuery(undefined, LIVE);

  const chatAgents = useMemo(
    () =>
      // Links close before the device is revoked, or they would bring it back.
      agents.data && machines.data && !isSigningOut
        ? toChatAgents(agents.data, machines.data)
        : undefined,
    [agents.data, machines.data, isSigningOut],
  );
  const { refetch: loadAgents } = agents;
  const { refetch: loadMachines } = machines;
  const retry = useCallback(() => {
    void loadAgents();
    void loadMachines();
  }, [loadAgents, loadMachines]);
  const storage = useMemo(() => new AccountStorage(accountId), [accountId]);
  const connect = useMemo(
    () => connectorOf(accountId, () => void checkSession()),
    [accountId, checkSession],
  );

  return {
    agents: chatAgents,
    hasFailed: agents.isError || machines.isError,
    retry,
    storage,
    connect,
  };
};
