import { BaseException } from '../base.exception.js';

export abstract class InfrastructureException extends BaseException {
  readonly status = 503;
}
