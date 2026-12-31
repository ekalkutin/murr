import { HttpStatus } from '@nestjs/common';

import { BaseException } from '../base.exception.js';

export abstract class InfrastructureException<
  Code extends string = string,
> extends BaseException<Code> {
  readonly status: HttpStatus = HttpStatus.SERVICE_UNAVAILABLE;
}
