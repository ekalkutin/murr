import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import type {
  AccountId,
  SessionId,
} from '../../../../../shared/kernel/index.js';
import { SessionRepository } from '../../../application/ports/index.js';
import { Session } from '../../../domain/entities/index.js';

@Injectable()
export class SessionRepositoryImpl extends SessionRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async lockByAccount(accountId: AccountId): Promise<void> {
    const { writer } = this.database;
    await writer.execute(
      writer.raw
        .sql`SELECT pg_advisory_xact_lock(hashtextextended(${`sessions:${accountId.value}`}, 0))`
        .affectedCount()
        .build(),
    );
  }

  public override async add(session: Session): Promise<void> {
    const { id, accountId, client, createdAt, seenAt } = session;
    const { isNewDevice, expiresAt, endedAt, newDevicesSeenAt } = session;

    await this.database.writer.orm.identity.Session.upsert({
      create: {
        id: id.value,
        accountId: accountId.value,
        browser: client.browser,
        system: client.system,
        isNewDevice,
        createdAt,
        seenAt,
        expiresAt,
        endedAt,
        newDevicesSeenAt,
      },
      update: {},
    });
  }

  public override async markSeen(id: SessionId, seenAt: Date): Promise<void> {
    await this.byId(id).updateFirst({ seenAt });
  }

  public override async extend(id: SessionId, expiresAt: Date): Promise<void> {
    await this.byId(id).updateFirst({ expiresAt });
  }

  public override async end(id: SessionId, endedAt: Date): Promise<void> {
    await this.byId(id).updateFirst({ endedAt });
  }

  public override async confirmNewDevices(
    id: SessionId,
    until: Date,
  ): Promise<void> {
    await this.byId(id).updateFirst({ newDevicesSeenAt: until });
  }

  public override async findById(id: SessionId): Promise<Session | null> {
    const row = await this.database.reader.orm.identity.Session.where({
      id: id.value,
    }).first();

    return row ? restoreAggregate(() => Session.reconstitute(row)) : null;
  }

  public override async findLaterThan(
    accountId: AccountId,
    time: Date,
  ): Promise<Session[]> {
    const rows = await this.database.reader.orm.identity.Session.where({
      accountId: accountId.value,
    })
      .where((session) => session.createdAt.gt(time))
      .orderBy((session) => session.createdAt.asc())
      .all();

    return rows.map((row) => restoreAggregate(() => Session.reconstitute(row)));
  }

  public override async findExpired(): Promise<Session[]> {
    const rows = await this.database.reader.orm.identity.Session.where(
      (session) => session.expiresAt.lte(new Date()),
    ).all();

    return rows.map((row) => restoreAggregate(() => Session.reconstitute(row)));
  }

  public override async delete(id: SessionId): Promise<void> {
    await this.byId(id).deleteFirst();
  }

  private byId(id: SessionId) {
    return this.database.writer.orm.identity.Session.where({ id: id.value });
  }
}
