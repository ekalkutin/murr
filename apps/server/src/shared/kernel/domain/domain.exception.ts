import { BaseException } from '../base.exception.js';

export abstract class DomainException extends BaseException {
  readonly status = 422;
}
