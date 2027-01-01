import { randomInt } from 'node:crypto';

import { AccountId, WorkspaceId } from '../../../../shared/kernel/index.js';

export const PAIRING_CODE_LIFETIME_MS = 10 * 60 * 1000;
// Без 0, O, 1 и I: их путают, когда вводят код вручную.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const HALF_LENGTH = 4;

type CreateProps = Readonly<{
  workspaceId: WorkspaceId;
  ownerId: AccountId;
}>;

type ReconstituteProps = Readonly<{
  value: string;
  workspaceId: string;
  ownerId: string;
  expiresAt: Date;
}>;

const randomHalf = (): string =>
  Array.from(
    { length: HALF_LENGTH },
    () => ALPHABET[randomInt(ALPHABET.length)],
  ).join('');

/** Одноразовый код: машина, которая его предъявит, достанется `ownerId`. */
export class PairingCode {
  private constructor(
    readonly value: string,
    readonly workspaceId: WorkspaceId,
    readonly ownerId: AccountId,
    readonly expiresAt: Date,
  ) {}

  public static create(props: CreateProps): PairingCode {
    return new PairingCode(
      `${randomHalf()}-${randomHalf()}`,
      props.workspaceId,
      props.ownerId,
      new Date(Date.now() + PAIRING_CODE_LIFETIME_MS),
    );
  }

  public static reconstitute(props: ReconstituteProps): PairingCode {
    return new PairingCode(
      props.value,
      new WorkspaceId(props.workspaceId),
      new AccountId(props.ownerId),
      props.expiresAt,
    );
  }

  public get isExpired(): boolean {
    return this.expiresAt.getTime() <= Date.now();
  }
}
