import { useCallback, useEffect, useState } from 'react';

import {
  ChatCommand,
  type ChatsErrorCode,
  type SkillSourceDto,
} from '@murr/contracts/daemon/chats';

import { refusalCode } from './agent-requests';
import { useChats } from './use-chats';

/** Of one source: another needs another component. */
const useContent = <Content>(
  load: (signal: AbortSignal) => Promise<Content>,
) => {
  const [attempt, setAttempt] = useState(0);
  const [content, setContent] = useState<Content | null>(null);
  const [failure, setFailure] = useState<ChatsErrorCode | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(setContent, (error) =>
      setFailure(refusalCode(error)),
    );
    return () => controller.abort();
  }, [load, attempt]);

  return {
    content,
    failure,
    retry: () => {
      setFailure(null);
      setAttempt((current) => current + 1);
    },
  };
};

export const useSkillPreview = (machineId: string, source: SkillSourceDto) => {
  const { askMachine } = useChats();
  return useContent(
    useCallback(
      async (signal: AbortSignal) => {
        const answer = await askMachine(
          machineId,
          ChatCommand.PreviewSkill,
          { source },
          signal,
        );
        return answer.skill;
      },
      [askMachine, machineId, source],
    ),
  );
};

export const useSkillFile = (
  machineId: string,
  source: SkillSourceDto,
  file: string,
) => {
  const { askMachine } = useChats();
  return useContent(
    useCallback(
      (signal: AbortSignal) =>
        askMachine(
          machineId,
          ChatCommand.LoadSkillFile,
          { source, file },
          signal,
        ),
      [askMachine, machineId, source, file],
    ),
  );
};
