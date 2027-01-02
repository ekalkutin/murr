import { BaseException } from '../base.exception.js';
import { ExceptionKind } from '../exception-kind.js';

export abstract class ApplicationException<
  Code extends string = string,
> extends BaseException<Code> {}

export abstract class UnauthenticatedException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly kind = ExceptionKind.Unauthenticated;
}

export abstract class ForbiddenException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly kind = ExceptionKind.Forbidden;
}

export abstract class NotFoundException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly kind = ExceptionKind.NotFound;
}

export abstract class ConflictException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly kind = ExceptionKind.Conflict;
}

export abstract class TooManyRequestsException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly kind = ExceptionKind.TooManyRequests;
}
