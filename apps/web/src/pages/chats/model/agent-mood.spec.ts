import { expect, it } from 'vitest';

import { RunStatus, type ChatDto } from '@murr/contracts/daemon/chats';

import { AvatarMood } from '../../../shared/ui';

import { agentMood } from './agent-mood';
import { agentMark, ChatMark } from './chat-status';
import { initialMachineChats } from './machine-chats';

const online = initialMachineChats;
const lost = { ...initialMachineChats, isConnectionLost: true };

const chat = (status: RunStatus, changes: Partial<ChatDto> = {}) =>
  ({
    latestRun: { status },
    needsAnswer: false,
    readPosition: 0,
    latestAgentMessagePosition: 0,
    ...changes,
  }) as ChatDto;

const read = chat(RunStatus.Completed);
const unread = chat(RunStatus.Completed, { latestAgentMessagePosition: 2 });
const running = chat(RunStatus.Running);
const failed = chat(RunStatus.Failed);
const asking = chat(RunStatus.Waiting, { needsAnswer: true });

it.each([
  ['rests without chats', [], AvatarMood.Idle],
  ['rests when everything is read', [read], AvatarMood.Idle],
  ['rests after the user stopped it', [chat(RunStatus.Cancelled)], 'idle'],
  ['works', [read, running], AvatarMood.Working],
  ['has answered', [unread], AvatarMood.Responded],
  ['has failed', [failed], AvatarMood.Failed],
  ['was interrupted', [chat(RunStatus.Interrupted)], AvatarMood.Failed],
  ['waits for the user', [asking], AvatarMood.Waiting],
] as const)('%s', (_, chats, mood) => {
  expect(agentMood(online, [...chats])).toBe(mood);
});

it('shows the most urgent of several chats', () => {
  expect(agentMood(online, [unread, running])).toBe(AvatarMood.Working);
  expect(agentMood(online, [failed, asking])).toBe(AvatarMood.Waiting);
});

it('shows a failure again after the work in another chat', () => {
  expect(agentMood(online, [failed, running])).toBe(AvatarMood.Working);
  expect(agentMark(online, [failed, running])).toBe(ChatMark.Working);
  expect(agentMood(online, [failed, unread])).toBe(AvatarMood.Failed);
  expect(agentMark(online, [failed, unread])).toBe(ChatMark.Broken);
});

it('sleeps without a connection and does not claim to work', () => {
  expect(agentMood(lost, [running, asking])).toBe(AvatarMood.Asleep);
  expect(agentMark(lost, [running])).toBeNull();
  expect(agentMark(lost, [running, unread])).toBe(ChatMark.Unread);
  expect(agentMark(lost, [running, asking])).toBe(ChatMark.NeedsAnswer);
});
