import type { HttpStatus } from '@nestjs/common';

export type ErrorParams = Readonly<Record<string, string | number>>;

export interface ExceptionOptions extends ErrorOptions {
  /** Значения для текста ошибки, их видит клиент. */
  readonly params?: ErrorParams;
}

export abstract class BaseException<
  Code extends string = string,
> extends Error {
  abstract readonly status: HttpStatus;
  readonly params?: ErrorParams;

  constructor(
    message: string,
    readonly code: Code,
    options?: ExceptionOptions,
  ) {
    super(message, options);
    this.name = new.target.name;
    this.params = options?.params;
  }
}
