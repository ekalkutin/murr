import { expect, it } from 'vitest';

import { editMemory } from './edit-memory.js';

it.each([
  ['starts a file', '', { newText: '\n- Tea\n\n' }, '- Tea\n'],
  ['adds a line', '- Tea', { newText: '  - Green' }, '- Tea\n  - Green\n'],
  ['does not add the same twice', '- Tea\n', { newText: '- Tea' }, '- Tea\n'],
  [
    'adds what is only a part of a line',
    '- Tea at 5\n',
    { newText: '- Tea' },
    '- Tea at 5\n- Tea\n',
  ],
  [
    'replaces as it is written',
    'a $x b',
    { oldText: '$x', newText: "$& $'" },
    "a $& $' b",
  ],
  [
    'removes a line with its end',
    'a\nb\nc\n',
    { oldText: 'b', newText: '' },
    'a\nc\n',
  ],
  ['removes a part', 'a b c', { oldText: ' b', newText: '' }, 'a c'],
  ['leaves nothing', '- Tea\n', { oldText: '- Tea', newText: '' }, ''],
])('%s', (_, text, edit, expected) => {
  expect(editMemory(text, edit)).toBe(expected);
});

it.each([
  ['nothing to add', { newText: ' \n' }, 'nothing to save'],
  ['a text that is gone', { oldText: 'Milk', newText: '' }, '- Tea\n- Tea 2'],
  ['a text in two places', { oldText: 'Tea', newText: '' }, 'more than once'],
])('refuses %s', (_, edit, message) => {
  expect(() => editMemory('- Tea\n- Tea 2', edit)).toThrow(message);
});
