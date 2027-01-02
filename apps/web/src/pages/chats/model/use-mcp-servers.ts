import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import {
  ChatCommand,
  type ChatsErrorCode,
  type McpServerDto,
  type SaveMcpServerDto,
} from '@murr/contracts/daemon/chats';

import { refusalCode } from './agent-requests';
import { McpChecks } from './mcp-checks';
import { keptConnection } from './mcp-draft';
import { useChats } from './use-chats';

/** `null` if the machine has done it. */
type Refusal = ChatsErrorCode | null;

const refusalOf = (work: Promise<unknown>): Promise<Refusal> =>
  work.then(() => null, refusalCode);

export const useMcpServers = (machineId: string, isOnline: boolean) => {
  const { askMachine, watchMcpServers } = useChats();
  const [servers, setServers] = useState<McpServerDto[] | null>(null);
  const [failure, setFailure] = useState<Refusal>(null);
  const [checking] = useState(
    () =>
      new McpChecks((serverId) =>
        askMachine(machineId, ChatCommand.CheckMcpServer, { serverId }),
      ),
  );
  const checks = useSyncExternalStore(checking.subscribe, checking.get);

  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const listed = await askMachine(
          machineId,
          ChatCommand.ListMcpServers,
          {},
          signal,
        );
        setServers(listed.servers);
        setFailure(null);
      } catch (error) {
        setFailure(refusalCode(error));
      }
    },
    [askMachine, machineId],
  );

  useEffect(
    () => watchMcpServers(machineId, setServers),
    [watchMcpServers, machineId],
  );

  useEffect(() => {
    if (!isOnline) return;
    const controller = new AbortController();
    const load = () => void refresh(controller.signal);
    load();
    return () => controller.abort();
  }, [refresh, isOnline]);

  useEffect(() => {
    if (isOnline && servers) checking.cover(servers);
  }, [isOnline, servers, checking]);

  const put = (server: McpServerDto) =>
    setServers((current) =>
      current?.some(({ id }) => id === server.id)
        ? current.map((known) => (known.id === server.id ? server : known))
        : [...(current ?? []), server],
    );

  const save = async (data: SaveMcpServerDto) => {
    const { server } = await askMachine(
      machineId,
      ChatCommand.SaveMcpServer,
      data,
    );
    put(server);
    return server;
  };

  const signOut = async (serverId: string) =>
    put(
      (await askMachine(machineId, ChatCommand.SignOutMcpServer, { serverId }))
        .server,
    );

  const remove = async (serverId: string) => {
    await askMachine(machineId, ChatCommand.RemoveMcpServer, { serverId });
    setServers(
      (current) => current?.filter(({ id }) => id !== serverId) ?? null,
    );
  };

  return {
    servers,
    failure,
    refresh: () => void refresh(),
    answerOf: (server: McpServerDto) => McpChecks.answerOf(checks, server),
    check: (server: McpServerDto) => void checking.check(server),
    save: (data: SaveMcpServerDto) =>
      // The list does not show that the value of a key is new.
      refusalOf(save(data).then((server) => void checking.check(server))),
    allow: (
      { id: serverId, name, agentIds, connection }: McpServerDto,
      agentId: string,
      isAllowed: boolean,
    ) => {
      const others = agentIds.filter((id) => id !== agentId);
      return refusalOf(
        save({
          serverId,
          name,
          agentIds: isAllowed ? [...others, agentId] : others,
          connection: keptConnection(connection),
        }),
      );
    },
    signOut: (serverId: string) => refusalOf(signOut(serverId)),
    remove: (serverId: string) => refusalOf(remove(serverId)),
  };
};
export type McpServers = ReturnType<typeof useMcpServers>;
