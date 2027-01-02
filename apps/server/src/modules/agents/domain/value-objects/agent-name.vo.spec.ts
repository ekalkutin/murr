import { describe, expect, it } from 'vitest';

import { agentNameSchema } from '@murr/contracts/server/agents';

import { AgentName } from './agent-name.vo.js';

describe('AgentName', () => {
  it('compares names without regard to case', () => {
    expect(new AgentName('Мурзик').key).toBe(new AgentName('МУРЗИК').key);
  });

  it.each(['Kitty', 'Мурзик', 'code-reviewer', 'agent_007'])(
    'accepts %s',
    (name) => expect(agentNameSchema.parse(` ${name} `)).toBe(name),
  );

  it.each(['', 'two words', '@kitty', '-kitty', 'kitty_', 'a'.repeat(41)])(
    'rejects "%s"',
    (name) => expect(agentNameSchema.safeParse(name).success).toBe(false),
  );
});
