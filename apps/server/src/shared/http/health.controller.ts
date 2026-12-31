import { Controller, Get } from '@nestjs/common';

import { Database } from '../database/index.js';
import { InfrastructureException } from '../kernel/index.js';

class DatabaseUnavailable extends InfrastructureException<'DATABASE_UNAVAILABLE'> {
  constructor(options: ErrorOptions) {
    super('Database is unavailable', 'DATABASE_UNAVAILABLE', options);
  }
}

@Controller('health')
export class HealthController {
  constructor(private readonly database: Database) {}

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    try {
      await this.database.ping();
    } catch (error) {
      throw new DatabaseUnavailable({ cause: error });
    }

    return { status: 'ok' };
  }
}
