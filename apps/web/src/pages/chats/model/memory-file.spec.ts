import { expect, it } from 'vitest';

import { MAIN_MEMORY_FILE, MemoryLimits } from '@murr/contracts/daemon/chats';

import {
  baseHashOf,
  isTooLarge,
  isUnsaved,
  memoryFilesToShow,
  withDraft,
  withLoaded,
  withNewerTaken,
  withSaved,
} from './memory-file';

const FIRST = { text: 'tea', hash: '1' };
const SECOND = { text: 'coffee', hash: '2' };
const opened = withLoaded(undefined, FIRST);

it('shows what the agent has written while nothing is typed', () => {
  expect(withLoaded(opened, SECOND).base).toEqual(SECOND);
});

it('keeps the typed text when the file changes under it', () => {
  const changed = withLoaded(withDraft(opened, 'green tea'), SECOND);
  expect(changed).toEqual({ base: FIRST, draft: 'green tea', newer: SECOND });
  expect(baseHashOf(changed)).toBe('2');
  expect(withNewerTaken(changed)).toEqual(withLoaded(undefined, SECOND));
});

it('sees no conflict in the same text or the same version', () => {
  const typed = withDraft(opened, 'coffee');
  expect(isUnsaved(withLoaded(typed, SECOND))).toBe(false);
  expect(withLoaded(typed, FIRST)).toEqual(typed);
});

it('keeps what was typed while the text was being saved', () => {
  const typed = withDraft(withDraft(opened, 'coffee'), 'coffee, no sugar');
  expect(withSaved(typed, SECOND)).toEqual({
    base: SECOND,
    draft: 'coffee, no sugar',
    newer: null,
  });
});

it('has nothing to save once the text is typed back', () => {
  expect(isUnsaved(withDraft(withDraft(opened, 'x'), 'tea'))).toBe(false);
});

it('counts the limit in bytes', () => {
  const letters = MemoryLimits.mainFileMaxBytes / 2;
  expect(isTooLarge(MAIN_MEMORY_FILE, 'я'.repeat(letters))).toBe(false);
  expect(isTooLarge(MAIN_MEMORY_FILE, 'я'.repeat(letters + 1))).toBe(true);
});

it('always has the main file, and a lost topic while it is not saved', () => {
  const { main, topics } = memoryFilesToShow([], {
    'lost.md': withDraft(opened, 'green tea'),
    'read.md': opened,
  });
  expect(main).toEqual({ file: MAIN_MEMORY_FILE, updatedAt: null });
  expect(topics).toEqual([{ file: 'lost.md', updatedAt: null }]);
});
