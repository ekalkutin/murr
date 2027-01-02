import { useCallback, useEffect, useState } from 'react';

import type { ChatAgent, ChatsSource } from '../model/chats-source';

import type { MockSession } from './mock-session';

export const useMockSource = (session: MockSession): ChatsSource => {
  const { storage, connect, loadAgents } = session;
  const [agents, setAgents] = useState<ChatAgent[]>();
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    let isCurrent = true;
    loadAgents().then(
      (loaded) => isCurrent && setAgents(loaded),
      () => isCurrent && setHasFailed(true),
    );
    return () => {
      isCurrent = false;
    };
  }, [loadAgents, attempt]);

  const retry = useCallback(() => {
    setHasFailed(false);
    setAttempt((current) => current + 1);
  }, []);

  return { agents, hasFailed, retry, storage, connect };
};
