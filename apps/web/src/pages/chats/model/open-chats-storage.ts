import { z } from 'zod';

import type { AccountStorage } from '../../../shared/session';

import { noOpenChats, type OpenChats } from './open-chats';

const NAME = 'open-chats';

const uniqueIds = z.array(z.string()).transform((ids) => [...new Set(ids)]);

const storedSchema = z.object({
  lastAgentId: z.string().nullable(),
  byAgent: z.record(
    z.string(),
    z.object({ chatIds: uniqueIds, shownId: z.string() }),
  ),
});

export const readOpenChats = (storage: AccountStorage): OpenChats => {
  try {
    const stored = storedSchema.parse(JSON.parse(storage.get(NAME) ?? 'null'));
    return { ...noOpenChats, ...stored };
  } catch {
    return noOpenChats;
  }
};

export const writeOpenChats = (
  storage: AccountStorage,
  { lastAgentId, byAgent }: OpenChats,
): void => storage.set(NAME, JSON.stringify({ lastAgentId, byAgent }));
