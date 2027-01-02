import { expect, it } from 'vitest';

import { revealHidden } from './reveal-hidden';

it('shows characters that hide or reorder text', () => {
  expect(revealHidden('rm\u202e -rf')).toBe('rm[U+202E] -rf');
  expect(revealHidden('a\u200b\u{e0041}b')).toBe('a[U+200B][U+E0041]b');
  expect(revealHidden('a\u001b[2J')).toBe('a[U+001B][2J');
});

it('leaves usual text as it is', () => {
  const text = '# Привет\n\t- 👩‍💻 ok\r\n';
  expect(revealHidden(text)).toBe(text);
});
