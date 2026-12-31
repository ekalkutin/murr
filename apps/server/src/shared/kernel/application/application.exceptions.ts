import { BaseException } from '../base.exception.js';

export abstract class ApplicationException extends BaseException {}

export abstract class UnauthenticatedException extends ApplicationException {
  readonly status = 401;
}

export abstract class ForbiddenException extends ApplicationException {
  readonly status = 403;
}

export abstract class NotFoundException extends ApplicationException {
  readonly status = 404;
}

export abstract class ConflictException extends ApplicationException {
  readonly status = 409;
}
