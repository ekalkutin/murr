import { useSyncExternalStore } from 'react';

import {
  ChatCommand,
  CHATS_PROTOCOL_VERSION,
} from '@murr/contracts/daemon/chats';
import { LinkStatus } from '@murr/link/client';

import { AccountStorage } from '../../../shared/session';
import type { ChatAgent, ChatsSource } from '../model/chats-source';

import { MockDaemon } from './mock-daemon';
import { MockMcp } from './mock-mcp';
import {
  createScenario,
  replies,
  Scenario,
  type ScenarioData,
} from './scenarios';

export type MockSession = {
  /** Another one for every start, even of the same scenario. */
  id: string;
  scenario: Scenario;
  storage: AccountStorage;
  loadAgents: () => Promise<ChatAgent[]>;
  connect: ChatsSource['connect'];
  open: ScenarioData['open'];
  end: () => void;
};

const STORAGE_KEY = 'murr:chats-scenario';
const AGENTS_DELAY_MS = 350;
const CONNECT_DELAY_MS = 400;
const OFFLINE_DELAY_MS = 1200;
const RECONNECTING_MS = 4000;

/** One per scenario: the same id means different chats in them. */
const storageOf = (scenario: Scenario): AccountStorage =>
  new AccountStorage(`mock-${scenario}`);

const startSession = (scenario: Scenario): MockSession => {
  const data = createScenario(scenario);
  const daemons = new Map<string, MockDaemon>();
  for (const { machine } of data.agents) {
    if (!machine || daemons.has(machine.id)) continue;
    const agentIds = new Set(
      data.agents
        .filter((agent) => agent.machine?.id === machine.id)
        .map(({ id }) => id),
    );
    daemons.set(
      machine.id,
      new MockDaemon(
        data.chats.filter(({ agentId }) => agentIds.has(agentId)),
        {
          replies,
          rejectsMessages: data.rejectsMessages,
          memory: data.memory,
          skills: data.skills,
          mcp: data.mcpServers && new MockMcp(machine.id, data.mcpServers),
        },
      ),
    );
  }
  const mainMachineId = data.agents[0]?.machine?.id;
  const mainDaemon = mainMachineId && daemons.get(mainMachineId);
  if (mainDaemon) data.start?.(mainDaemon);

  let failsToLoad = data.agentsLoading === 'fails-once';
  let isBlocked = data.failure !== undefined;

  const loadAgents = () =>
    new Promise<ChatAgent[]>((resolve, reject) => {
      if (data.agentsLoading === 'forever') return;
      const fails = failsToLoad;
      setTimeout(() => {
        if (!fails) return resolve(data.agents);
        failsToLoad = false;
        reject(new Error('The scenario fails the first load'));
      }, AGENTS_DELAY_MS);
    });

  const connect: ChatsSource['connect'] = (machine, listener) => {
    const daemon = daemons.get(machine.id);
    let isOnline = false;
    let timers: ReturnType<typeof setTimeout>[] = [];
    let stopListening = () => {};
    const later = (action: () => void, ms: number) =>
      timers.push(setTimeout(action, ms));
    const disconnect = () => {
      timers.forEach(clearTimeout);
      timers = [];
      stopListening();
      isOnline = false;
    };
    const goOffline = () =>
      listener.onState({ status: LinkStatus.Offline, failure: data.failure! });
    const lose = () => {
      disconnect();
      listener.onState({ status: LinkStatus.Reconnecting });
      later(goOffline, RECONNECTING_MS);
    };
    const goOnline = () => {
      stopListening = daemon?.listen(listener.onEvent) ?? stopListening;
      isOnline = true;
      listener.onState({ status: LinkStatus.Online });
      daemon?.handle({
        id: crypto.randomUUID(),
        command: ChatCommand.Subscribe,
        data: { protocolVersion: CHATS_PROTOCOL_VERSION, cursor: null },
      });
    };
    const open = () => {
      disconnect();
      const breaks = isBlocked && machine.id === mainMachineId;
      if (!breaks) return later(goOnline, CONNECT_DELAY_MS);
      if (data.offlineAfterMs === undefined)
        return later(goOffline, OFFLINE_DELAY_MS);
      later(goOnline, CONNECT_DELAY_MS);
      later(lose, data.offlineAfterMs);
    };

    listener.onState({ status: LinkStatus.Connecting });
    open();
    return {
      send: (command) => {
        if (isOnline) daemon?.handle(command);
      },
      forget: () => {},
      reconnect: () => {
        if (machine.id === mainMachineId) isBlocked = false;
        open();
      },
      close: disconnect,
    };
  };

  return {
    id: crypto.randomUUID(),
    scenario,
    storage: storageOf(scenario),
    loadAgents,
    connect,
    open: data.open,
    end: () => daemons.forEach((daemon) => daemon.shutDown()),
  };
};

const savedScenario = (): Scenario | undefined => {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  return Object.values(Scenario).find((scenario) => scenario === saved);
};

/** `undefined` until it is read, `null` for real chats. */
let session: MockSession | null | undefined;
const listeners = new Set<() => void>();

const getSession = (): MockSession | null => {
  if (session === undefined) {
    const saved = savedScenario();
    session = saved ? startSession(saved) : null;
  }
  return session;
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const replaceSession = (next: MockSession | null): void => {
  session?.end();
  session = next;
  for (const listener of listeners) listener();
};

export const startScenario = (scenario: Scenario): MockSession => {
  sessionStorage.setItem(STORAGE_KEY, scenario);
  storageOf(scenario).clear();
  const next = startSession(scenario);
  replaceSession(next);
  return next;
};

export const endScenario = (): void => {
  sessionStorage.removeItem(STORAGE_KEY);
  replaceSession(null);
};

/** `null` while the page shows real chats. */
export const useMockSession = (): MockSession | null =>
  useSyncExternalStore(subscribe, getSession);
