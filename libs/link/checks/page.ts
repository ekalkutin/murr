import type { ChatCommandDto } from '@murr/contracts/daemon/chats';
import { IdentityApi } from '@murr/contracts/server/identity';
import { MachinesApi, type MachineDto } from '@murr/contracts/server/machines';

import {
  ChatsClient,
  createDeviceStore,
  createLinkServer,
  dialMachine,
  watchPage,
} from '../src/client/index.ts';

/** What the page does, one line for every event with the time of the page. */
const log: { at: number; type: string; data: unknown }[] = [];
const write = (type: string, data: unknown) =>
  log.push({ at: Date.now(), type, data });

const server = createLinkServer();
const store = createDeviceStore();
let client: ChatsClient | undefined;

const api = async <T>(method: string, path: string, body?: object) => {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    data: (text ? JSON.parse(text) : null) as T,
  };
};

const start = async (stunServers: string[]): Promise<void> => {
  const { data: account } = await api<{ id: string }>('GET', IdentityApi.Me);
  const { data: machines } = await api<MachineDto[]>('GET', MachinesApi.List);
  const machine = machines[0]!;
  client = new ChatsClient(
    (signal) =>
      dialMachine(
        { server, store, accountId: account.id, machine, stunServers },
        signal,
      ),
    {
      onState: (state) => write('state', state),
      onEvent: (event) => write('event', event),
    },
  );
  watchPage(client);
  client.start();
};

const signOut = async (): Promise<void> => {
  const { data: account } = await api<{ id: string }>('GET', IdentityApi.Me);
  const device = await store.find(account.id);
  await server.revokeDevice(device!.id);
  await store.clear();
};

const check = {
  log,
  api,
  start,
  signOut,
  send: (command: ChatCommandDto) => client!.send(command),
  stop: () => client!.stop(),
  /** Without a look at the account: the session may have ended. */
  restart: () => {
    log.length = 0;
    client!.start();
  },
};
export type CheckPage = typeof check;
declare global {
  interface Window {
    check: CheckPage;
  }
}
window.check = check;
