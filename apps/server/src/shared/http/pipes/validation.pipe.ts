import { Injectable, StandardSchemaValidationPipe } from '@nestjs/common';

import { ValidationFailed } from '../exceptions/index.js';

@Injectable()
export class ValidationPipe extends StandardSchemaValidationPipe {
  constructor() {
    super({
      exceptionFactory: (issues) => {
        const fields: Record<string, string> = {};
        for (const { path = [], message } of issues) {
          const field = path
            .map((part) => String(typeof part === 'object' ? part.key : part))
            .join('.');
          if (field) fields[field] ??= message;
        }
        return new ValidationFailed(fields);
      },
    });
  }
}
