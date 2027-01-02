// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import {
  ChatCommand,
  ChatsErrorCode,
  type FoundSkillDto,
} from '@murr/contracts/daemon/chats';

import { RequestRefusal } from './agent-requests';
import type { AgentSkills } from './use-agent-skills';
import { ChatsContext, type Chats } from './use-chats';
import { NewSkillStep, useNewSkill, type NewSkill } from './use-new-skill';

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const skillOf = (name: string): FoundSkillDto => ({
  name,
  description: 'Does it',
  source: {
    owner: 'ann',
    repo: 'skills',
    commit: 'a'.repeat(40),
    path: `skills/${name}`,
  },
});
const ONE = skillOf('one');
const TWO = skillOf('two');

/** The answers come when the test gives them. */
const open = async () => {
  const askMachine = vi.fn();
  const skills = { add: vi.fn(), refresh: vi.fn() };
  let current!: NewSkill;
  const Probe = () => {
    current = useNewSkill('machine', 'agent', skills as unknown as AgentSkills);
    return null;
  };
  await act(() =>
    createRoot(document.createElement('div')).render(
      createElement(
        ChatsContext,
        { value: { agents: [], askMachine } as unknown as Chats },
        createElement(Probe),
      ),
    ),
  );
  /** Starts an action and returns the way to answer it. */
  const start = async (action: (flow: NewSkill) => unknown) => {
    const answer = Promise.withResolvers<unknown>();
    askMachine.mockReturnValueOnce(answer.promise);
    await act(async () => void action(current));
    return {
      resolve: (data: unknown) => act(async () => answer.resolve(data)),
      reject: (code: ChatsErrorCode) =>
        act(async () => answer.reject(new RequestRefusal(code))),
    };
  };
  const look = async (skill: FoundSkillDto) => {
    const preview = await start((flow) => flow.choose(skill));
    await preview.resolve({ skill });
  };
  await act(async () => current.open());
  return { askMachine, skills, start, look, flow: () => current };
};

it('lets the user choose and installs exactly what was shown', async () => {
  const { askMachine, skills, start, look, flow } = await open();
  const finding = await start(({ find }) => find());
  await finding.resolve({ skills: [ONE, TWO] });
  expect(flow().step).toBe(NewSkillStep.Choice);

  await look(TWO);
  const installing = await start(({ install }) => install());
  expect(askMachine).toHaveBeenLastCalledWith(
    'machine',
    ChatCommand.InstallSkill,
    { agentId: 'agent', source: TWO.source },
  );
  await installing.resolve({ skill: TWO });
  expect(skills.add).toHaveBeenCalledExactlyOnceWith(TWO);
  expect(flow().isOpen).toBe(false);
});

it('shows the only skill at once and goes back to the link', async () => {
  const { askMachine, start, flow } = await open();
  const finding = await start(({ find }) => find());
  askMachine.mockResolvedValueOnce({ skill: ONE });
  await finding.resolve({ skills: [ONE] });
  expect(flow()).toMatchObject({ step: NewSkillStep.Preview, preview: ONE });
  await act(async () => flow().back());
  expect(flow().step).toBe(NewSkillStep.Link);
});

it('stays on the preview when the machine refuses to install', async () => {
  const { start, look, flow } = await open();
  await look(ONE);
  const installing = await start(({ install }) => install());
  await installing.reject(ChatsErrorCode.SkillNameTaken);
  expect(flow()).toMatchObject({
    step: NewSkillStep.Preview,
    failure: ChatsErrorCode.SkillNameTaken,
    isInstalling: false,
  });
});

it('only refreshes the list if the user left before the end', async () => {
  const { skills, start, look, flow } = await open();
  await look(ONE);
  const installing = await start(({ install }) => install());
  await act(async () => {
    flow().close();
    flow().open();
  });
  await installing.resolve({ skill: ONE });
  expect(flow().isOpen).toBe(true);
  expect(skills.add).not.toHaveBeenCalled();
  expect(skills.refresh).toHaveBeenCalledOnce();
});
