import { expect, it } from 'vitest';

import {
  headingMessage,
  optionMessage,
  splitDescription,
} from './adapter-wording';

it('knows only whole fixed phrases', () => {
  expect(headingMessage('Run command?')).toBe('approvalCommand');
  expect(headingMessage('echo Run command?')).toBeNull();
  expect(headingMessage('constructor')).toBeNull();
  expect(optionMessage('Yes, proceed')).toBeNull();
});

it('keeps a command as it is', () => {
  const command = "cat <<'E'\n\nEdit files\n\nE";

  expect(splitDescription('Run command?', command)).toEqual({
    reason: null,
    details: command,
  });
});

it('drops what repeats the heading', () => {
  expect(
    splitDescription('Make edits?', 'Editing files\n\n/srv/shop/a.ts'),
  ).toEqual({ reason: null, details: '/srv/shop/a.ts' });
});

it('takes the reason apart', () => {
  expect(splitDescription('rm -r dist', 'Reason: outside the folder')).toEqual({
    reason: 'outside the folder',
    details: '',
  });
});
