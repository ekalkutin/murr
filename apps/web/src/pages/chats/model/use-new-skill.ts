import { useEffect, useRef, useState } from 'react';

import {
  ChatCommand,
  type ChatsErrorCode,
  type FoundSkillDto,
  type SkillPreviewDto,
} from '@murr/contracts/daemon/chats';

import { refusalCode } from './agent-requests';
import type { AgentSkills } from './use-agent-skills';
import { useChats } from './use-chats';

export const NewSkillStep = {
  Link: 'link',
  Choice: 'choice',
  Preview: 'preview',
} as const;
export type NewSkillStep = (typeof NewSkillStep)[keyof typeof NewSkillStep];

/** From a link to an installed skill: find, choose if there are several, look, install. */
export const useNewSkill = (
  machineId: string,
  agentId: string,
  skills: AgentSkills,
) => {
  const { askMachine } = useChats();
  const [isOpen, setIsOpen] = useState(false);
  const [link, setLink] = useState('');
  const [found, setFound] = useState<FoundSkillDto[]>([]);
  const [chosen, setChosen] = useState<FoundSkillDto | null>(null);
  const [preview, setPreview] = useState<SkillPreviewDto | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [failure, setFailure] = useState<ChatsErrorCode | null>(null);
  const request = useRef<AbortController>(null);

  /** An answer to what the user has left must not bring it back. */
  const cancel = () => {
    request.current?.abort();
    request.current = null;
    setIsPending(false);
    setIsInstalling(false);
    setFailure(null);
  };
  useEffect(() => () => request.current?.abort(), []);

  const run = async (work: (signal: AbortSignal) => Promise<void>) => {
    cancel();
    const controller = new AbortController();
    request.current = controller;
    setIsPending(true);
    try {
      await work(controller.signal);
    } catch (error) {
      const code = refusalCode(error);
      if (!controller.signal.aborted) setFailure(code);
    }
    if (controller.signal.aborted) return;
    setIsPending(false);
    setIsInstalling(false);
  };

  const load = async (skill: FoundSkillDto, signal: AbortSignal) => {
    setChosen(skill);
    setPreview(null);
    const answer = await askMachine(
      machineId,
      ChatCommand.PreviewSkill,
      { source: skill.source },
      signal,
    );
    setPreview(answer.skill);
  };

  const close = () => {
    cancel();
    setIsOpen(false);
    setLink('');
    setFound([]);
    setChosen(null);
    setPreview(null);
  };

  const stepOf = (): NewSkillStep => {
    if (chosen) return NewSkillStep.Preview;
    return found.length ? NewSkillStep.Choice : NewSkillStep.Link;
  };
  const step = stepOf();

  return {
    isOpen,
    step,
    link,
    found,
    chosen,
    preview,
    isPending,
    isInstalling,
    failure,
    open: () => setIsOpen(true),
    close,
    setLink: (text: string) => {
      setLink(text);
      setFailure(null);
    },
    cancel,
    find: () =>
      run(async (signal) => {
        const answer = await askMachine(
          machineId,
          ChatCommand.FindSkills,
          { link: link.trim() },
          signal,
        );
        setFound(answer.skills);
        if (answer.skills.length === 1) await load(answer.skills[0]!, signal);
      }),
    choose: (skill: FoundSkillDto) => run((signal) => load(skill, signal)),
    install: () =>
      run(async (signal) => {
        if (!preview) return;
        setIsInstalling(true);
        // Goes on even if the user leaves: the machine has the command already.
        const { skill } = await askMachine(
          machineId,
          ChatCommand.InstallSkill,
          { agentId, source: preview.source },
        );
        if (signal.aborted) return skills.refresh();
        close();
        skills.add(skill);
      }),
    back: () => {
      cancel();
      if (step === NewSkillStep.Link) return close();
      if (step === NewSkillStep.Choice || found.length === 1) setFound([]);
      setChosen(null);
      setPreview(null);
    },
  };
};
export type NewSkill = ReturnType<typeof useNewSkill>;
