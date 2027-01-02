import { useSyncExternalStore } from 'react';

import {
  ConnectionStatus,
  type ChatsSource,
  type MachineListener,
} from '../model/chats-source';

import { MockDaemon } from './mock-daemon';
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
  source: ChatsSource;
  open: ScenarioData['open'];
  end: () => void;
};

const STORAGE_KEY = 'murr:chats-scenario';
const AGENTS_DELAY_MS = 350;
const CONNECT_DELAY_MS = 400;
const OFFLINE_DELAY_MS = 1200;

/** One per scenario: the same id means different chats in them. */
const openChatsKey = (scenario: Scenario): string =>
  `murr:mock-open-chats:${scenario}`;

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
        { replies, rejectsMessages: data.rejectsMessages },
      ),
    );
  }
  const mainMachineId = data.agents[0]?.machine?.id;
  const mainDaemon = mainMachineId && daemons.get(mainMachineId);
  if (mainDaemon) data.start?.(mainDaemon);

  let failsToLoad = data.agentsLoading === 'fails-once';
  let isBlocked = data.offlineReason !== undefined;
  const online = new Set<string>();
  const connects = new Map<string, () => void>();

  const source: ChatsSource = {
    openChatsKey: openChatsKey(scenario),
    loadAgents: () =>
      new Promise((resolve, reject) => {
        if (data.agentsLoading === 'forever') return;
        const fails = failsToLoad;
        setTimeout(() => {
          if (!fails) return resolve(data.agents);
          failsToLoad = false;
          reject(new Error('The scenario fails the first load'));
        }, AGENTS_DELAY_MS);
      }),
    connect: (machineId: string, listener: MachineListener) => {
      const daemon = daemons.get(machineId);
      let timers: ReturnType<typeof setTimeout>[] = [];
      let stopListening = () => {};
      const later = (action: () => void, ms: number) =>
        timers.push(setTimeout(action, ms));
      const goOffline = () => {
        stopListening();
        online.delete(machineId);
        listener.onConnection({
          status: ConnectionStatus.Offline,
          reason: data.offlineReason!,
        });
      };
      const goOnline = () => {
        stopListening = daemon?.listen(listener.onEvent) ?? stopListening;
        online.add(machineId);
        listener.onConnection({ status: ConnectionStatus.Online });
      };
      const open = () => {
        listener.onConnection({ status: ConnectionStatus.Connecting });
        const breaks = isBlocked && machineId === mainMachineId;
        if (!breaks) later(goOnline, CONNECT_DELAY_MS);
        else if (data.offlineAfterMs === undefined)
          later(goOffline, OFFLINE_DELAY_MS);
        else {
          later(goOnline, CONNECT_DELAY_MS);
          later(goOffline, data.offlineAfterMs);
        }
      };
      connects.set(machineId, open);
      open();
      return () => {
        timers.forEach(clearTimeout);
        timers = [];
        stopListening();
        online.delete(machineId);
        connects.delete(machineId);
      };
    },
    reconnect: (machineId) => {
      if (machineId === mainMachineId) isBlocked = false;
      connects.get(machineId)?.();
    },
    send: (machineId, command) => {
      if (online.has(machineId)) daemons.get(machineId)?.handle(command);
    },
  };

  return {
    id: crypto.randomUUID(),
    scenario,
    source,
    open: data.open,
    end: () => daemons.forEach((daemon) => daemon.shutDown()),
  };
};

const savedScenario = (): Scenario => {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  return (
    Object.values(Scenario).find((scenario) => scenario === saved) ??
    Scenario.Normal
  );
};

let session: MockSession | undefined;
const listeners = new Set<() => void>();

const getSession = (): MockSession =>
  (session ??= startSession(savedScenario()));

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const startScenario = (scenario: Scenario): MockSession => {
  session?.end();
  sessionStorage.setItem(STORAGE_KEY, scenario);
  localStorage.removeItem(openChatsKey(scenario));
  session = startSession(scenario);
  for (const listener of listeners) listener();
  return session;
};

export const useMockSession = (): MockSession =>
  useSyncExternalStore(subscribe, getSession);
