import { expect, it } from 'vitest';

import {
  isCommandLine,
  joinCommandLine,
  splitCommandLine,
} from './command-line';

it('splits a command the way a terminal does', () => {
  expect(
    splitCommandLine(` npx -y @scope/server "C:\\My Files" --name='a "b"' '' `),
  ).toEqual(['npx', '-y', '@scope/server', 'C:\\My Files', '--name=a "b"', '']);
});

it.each([
  [['npx', '-y', 'server']],
  [['a b', '', `it's "here"`, 'C:\\Program Files\\node.exe', '"']],
])('shows %j so that it can be read back', (words) => {
  expect(splitCommandLine(joinCommandLine(words))).toEqual(words);
});

it('notices a quote without a pair', () => {
  expect(isCommandLine('node "my server.js')).toBe(false);
  expect(isCommandLine(`node "it's here"`)).toBe(true);
});
