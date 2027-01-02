import { expect, it } from 'vitest';

import { AgentNameInvalid } from '../exceptions/index.js';

import { AgentName } from './agent-name.vo.js';

it('compares names without regard to case', () => {
  expect(new AgentName('Мурзик').key).toBe(new AgentName('МУРЗИК').key);
});

it.each(['Kitty', 'Мурзик', 'code-reviewer', 'agent_007'])(
  'accepts %s',
  (name) => expect(new AgentName(` ${name} `).value).toBe(name),
);

it('adds a number and stays within the limit', () => {
  expect(new AgentName('Kitty').withNumber(2).value).toBe('Kitty-2');
  const long = `${'a'.repeat(37)}-bc`;
  expect(new AgentName(long).withNumber(2).value).toBe(`${'a'.repeat(37)}-2`);
});

it.each(['', 'two words', '@kitty', '-kitty', 'kitty_', 'a'.repeat(41)])(
  'rejects "%s"',
  (name) => expect(() => new AgentName(name)).toThrow(AgentNameInvalid),
);
