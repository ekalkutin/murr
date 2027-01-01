import {
  CommonErrorCode,
  type ApiErrorDto,
} from '@murr/contracts/server/errors';

import { BaseException, ExceptionKind } from '../../kernel/index.js';

export class ValidationFailed extends BaseException<CommonErrorCode> {
  readonly kind = ExceptionKind.InvalidInput;

  constructor(readonly fields: NonNullable<ApiErrorDto['fields']>) {
    super('Request validation failed', CommonErrorCode.ValidationFailed);
  }
}
