import { EmailInvalid } from '../exceptions/index.js';

const emailPattern = /^[^\s@]+@[^\s@]+$/;

/** Регистр не важен: `Foo@x.com` и `foo@x.com` — один аккаунт. */
export class Email {
  readonly value: string;

  constructor(value: string) {
    this.value = value.trim().toLowerCase();
    if (!emailPattern.test(this.value)) throw new EmailInvalid();
  }
}
