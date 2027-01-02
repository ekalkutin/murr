import { expect, it } from 'vitest';

import { RunStatus, type ChatDto } from '@murr/contracts/daemon/chats';

import { AvatarMood } from '../../../shared/ui';

import { agentMood } from './agent-mood';
import { ConnectionStatus, OfflineReason } from './chats-source';
import { initialMachineChats } from './machine-chats';

const online = {
  ...initialMachineChats,
  connection: { status: ConnectionStatus.Online },
};
const offline = {
  ...initialMachineChats,
  connection: {
    status: ConnectionStatus.Offline,
    reason: OfflineReason.TimedOut,
  },
};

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
  expect(agentMood(online, [running, failed])).toBe(AvatarMood.Failed);
  expect(agentMood(online, [failed, asking])).toBe(AvatarMood.Waiting);
});

it('sleeps without a connection, whatever the chats say', () => {
  expect(agentMood(offline, [running, asking])).toBe(AvatarMood.Asleep);
});
