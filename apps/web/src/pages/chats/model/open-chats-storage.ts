import { z } from 'zod';

import { noOpenChats, type OpenChats } from './open-chats';

const storedSchema = z.object({
  lastAgentId: z.string().nullable(),
  byAgent: z.record(
    z.string(),
    z.object({ chatIds: z.array(z.string()), shownId: z.string() }),
  ),
});

export const readOpenChats = (key: string): OpenChats => {
  try {
    const stored = storedSchema.parse(
      JSON.parse(localStorage.getItem(key) ?? 'null'),
    );
    return { ...noOpenChats, ...stored };
  } catch {
    return noOpenChats;
  }
};

export const writeOpenChats = (
  key: string,
  { lastAgentId, byAgent }: OpenChats,
): void => {
  try {
    localStorage.setItem(key, JSON.stringify({ lastAgentId, byAgent }));
  } catch {
    // Without storage tabs last until the page is closed.
  }
};
