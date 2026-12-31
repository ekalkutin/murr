import { HttpStatus } from '@nestjs/common';

import { BaseException } from '../base.exception.js';

export abstract class DomainException<
  Code extends string = string,
> extends BaseException<Code> {
  readonly status: HttpStatus = HttpStatus.UNPROCESSABLE_ENTITY;
}
