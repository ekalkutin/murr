import { z } from 'zod';

import { chatCommandSchema } from '@murr/contracts/daemon/chats';

import type { AccountStorage } from '../../../shared/session';

import type { ChatAgent } from './chats-source';
import type { Request } from './machine-chats';

/** A message the machine has not confirmed yet, kept in case the page closes. */
export type UnsentMessage = Pick<Request, 'command' | 'sentAt'>;

const PREFIX = 'unsent';

const storedSchema = z.object({
  agentId: z.string(),
  sentAt: z.string(),
  command: chatCommandSchema,
});

const nameOf = (machineId: string, commandId: string): string =>
  [PREFIX, machineId, commandId].join(':');

const namesOf = (storage: AccountStorage, ...prefix: string[]): string[] =>
  storage
    .names()
    .filter((name) => name.startsWith([PREFIX, ...prefix, ''].join(':')));

const read = (storage: AccountStorage, name: string) => {
  try {
    return storedSchema.parse(JSON.parse(storage.get(name) ?? 'null'));
  } catch {
    return null;
  }
};

export const saveUnsent = (
  storage: AccountStorage,
  machineId: string,
  message: UnsentMessage & { agentId: string },
): void =>
  storage.set(nameOf(machineId, message.command.id), JSON.stringify(message));

export const dropUnsent = (
  storage: AccountStorage,
  machineId: string,
  commandId: string,
): void => storage.set(nameOf(machineId, commandId), null);

/** In the order they were written. */
export const unsentMessages = (
  storage: AccountStorage,
  machineId: string,
): UnsentMessage[] =>
  namesOf(storage, machineId)
    .flatMap((name) => read(storage, name) ?? [])
    .toSorted((a, b) => a.sentAt.localeCompare(b.sentAt));

export const dropUnsentOfLostAgents = (
  storage: AccountStorage,
  agents: ChatAgent[],
): void => {
  for (const name of namesOf(storage)) {
    const agentId = read(storage, name)?.agentId;
    if (!agents.some(({ id }) => id === agentId)) storage.set(name, null);
  }
};
