import { expect, it } from 'vitest';

import { EmailInvalid } from '../exceptions/index.js';

import { Email } from './email.vo.js';

it('ignores the case and the spaces around', () => {
  expect(new Email(' Foo@Example.com ').value).toBe('foo@example.com');
});

it.each(['', 'foo', '@example.com', 'foo@', 'f oo@example.com'])(
  'rejects %o',
  (value) => {
    expect(() => new Email(value)).toThrow(EmailInvalid);
  },
);
