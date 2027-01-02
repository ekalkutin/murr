import { useCallback, useEffect, useState } from 'react';

import {
  ChatCommand,
  type ChatsErrorCode,
  type InstalledSkillDto,
} from '@murr/contracts/daemon/chats';

import { refusalCode } from './agent-requests';
import { useChats } from './use-chats';

export const useAgentSkills = (
  machineId: string,
  agentId: string,
  isOnline: boolean,
) => {
  const { askMachine } = useChats();
  const [skills, setSkills] = useState<InstalledSkillDto[] | null>(null);
  const [failure, setFailure] = useState<ChatsErrorCode | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const listed = await askMachine(
          machineId,
          ChatCommand.ListSkills,
          { agentId },
          signal,
        );
        setSkills(listed.skills);
        setFailure(null);
      } catch (error) {
        setFailure(refusalCode(error));
      }
    },
    [askMachine, machineId, agentId],
  );

  useEffect(() => {
    if (!isOnline) return;
    const controller = new AbortController();
    const load = () => void refresh(controller.signal);
    load();
    // Another window may have changed them.
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      window.removeEventListener('focus', load);
    };
  }, [refresh, isOnline]);

  const remove = async (name: string): Promise<ChatsErrorCode | null> => {
    try {
      await askMachine(machineId, ChatCommand.RemoveSkill, { agentId, name });
    } catch (error) {
      return refusalCode(error);
    }
    setSkills(
      (current) => current?.filter((skill) => skill.name !== name) ?? null,
    );
    setChosen(null);
    void refresh();
    return null;
  };

  const chosenSkill = skills?.find(({ name }) => name === chosen);

  return {
    skills,
    failure,
    /** The first one is open until another is chosen. */
    skill: chosenSkill ?? skills?.[0] ?? null,
    isChosen: chosenSkill !== undefined,
    choose: (name: string | null) => {
      setChosen(name);
      setAdded(null);
    },
    /** The skill that has just been installed. */
    added,
    /** Shows the new skill before the list comes again. */
    add: (skill: InstalledSkillDto) => {
      setSkills((current) =>
        [
          ...(current ?? []).filter(({ name }) => name !== skill.name),
          skill,
        ].toSorted((a, b) => a.name.localeCompare(b.name)),
      );
      setChosen(skill.name);
      setAdded(skill.name);
      void refresh();
    },
    remove,
    refresh: () => void refresh(),
  };
};
export type AgentSkills = ReturnType<typeof useAgentSkills>;
