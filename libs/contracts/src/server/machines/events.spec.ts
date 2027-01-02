import { expect, it } from 'vitest';

import { serverEventSchema } from './index.ts';

const agent = {
  id: '0b0e7c5e-93a5-4f0e-9a55-3f0d1c0f7a11',
  name: 'Kitty',
  description: '',
  instructions: '',
  permissionMode: 'ask',
  folders: [],
  runtimeKind: 'codex',
  avatar: null,
};

it('keeps known agents and deletions next to an agent of a newer server', () => {
  const event = {
    event: 'agents',
    data: {
      agents: [{ ...agent, runtimeKind: 'openrouter' }, agent],
      deletedAgentIds: [agent.id],
      accountId: agent.id,
      projectFolders: ['/home/ann/murr'],
    },
  };

  expect(serverEventSchema.parse(event)).toEqual({
    ...event,
    data: { ...event.data, agents: [agent] },
  });
});
