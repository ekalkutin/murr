import { expect, it } from 'vitest';

import { PasswordHasherImpl } from './password-hasher.impl.js';

const passwords = new PasswordHasherImpl();

it('accepts only the original password', async () => {
  const hash = await passwords.hash('correct horse');

  expect(await passwords.verify('correct horse', hash)).toBe(true);
  expect(await passwords.verify('wrong horse', hash)).toBe(false);
});

it('salts every hash', async () => {
  expect(await passwords.hash('same')).not.toBe(await passwords.hash('same'));
});
