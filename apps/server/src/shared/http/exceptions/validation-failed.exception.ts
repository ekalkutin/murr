import { HttpStatus } from '@nestjs/common';

import {
  CommonErrorCode,
  type ApiErrorDto,
} from '@murr/contracts/server/errors';

import { BaseException } from '../../kernel/index.js';

export class ValidationFailed extends BaseException<CommonErrorCode> {
  readonly status = HttpStatus.BAD_REQUEST;

  constructor(readonly fields: NonNullable<ApiErrorDto['fields']>) {
    super('Request validation failed', CommonErrorCode.ValidationFailed);
  }
}
