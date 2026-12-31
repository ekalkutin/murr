import type { HttpStatus } from '@nestjs/common';

export abstract class BaseException<
  Code extends string = string,
> extends Error {
  abstract readonly status: HttpStatus;

  constructor(
    message: string,
    readonly code: Code,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}
