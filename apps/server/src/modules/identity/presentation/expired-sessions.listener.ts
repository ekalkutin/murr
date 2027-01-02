import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { exhaustMap, Subscription, timer } from 'rxjs';

import { EndExpiredSessionsUseCase } from '../application/use-cases/index.js';

const HOUR_MS = 60 * 60_000;

@Injectable()
export class ExpiredSessionsListener
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ExpiredSessionsListener.name);
  private readonly subscription = new Subscription();

  constructor(private readonly endExpiredSessions: EndExpiredSessionsUseCase) {}

  public onApplicationBootstrap(): void {
    this.subscription.add(
      timer(0, HOUR_MS)
        .pipe(exhaustMap(() => this.endExpired()))
        .subscribe(),
    );
  }

  public onModuleDestroy(): void {
    this.subscription.unsubscribe();
  }

  private async endExpired(): Promise<void> {
    try {
      await this.endExpiredSessions.execute();
    } catch (error) {
      this.logger.error(error);
    }
  }
}
