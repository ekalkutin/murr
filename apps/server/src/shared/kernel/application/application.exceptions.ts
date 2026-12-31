import { HttpStatus } from '@nestjs/common';

import { BaseException } from '../base.exception.js';

export abstract class ApplicationException<
  Code extends string = string,
> extends BaseException<Code> {}

export abstract class UnauthenticatedException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly status = HttpStatus.UNAUTHORIZED;
}

export abstract class ForbiddenException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly status = HttpStatus.FORBIDDEN;
}

export abstract class NotFoundException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly status = HttpStatus.NOT_FOUND;
}

export abstract class ConflictException<
  Code extends string = string,
> extends ApplicationException<Code> {
  readonly status = HttpStatus.CONFLICT;
}
