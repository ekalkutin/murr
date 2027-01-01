import { DomainException } from '../../../../shared/kernel/index.js';

export class EmailInvalid extends DomainException<'EMAIL_INVALID'> {
  constructor() {
    super('Email is invalid', 'EMAIL_INVALID');
  }
}
