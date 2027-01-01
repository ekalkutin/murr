import { BaseException } from '../base.exception.js';
import { ExceptionKind } from '../exception-kind.js';

export abstract class DomainException<
  Code extends string = string,
> extends BaseException<Code> {
  readonly kind: ExceptionKind = ExceptionKind.RuleViolated;
}
