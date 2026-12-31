import { randomUUIDv7 } from 'node:crypto';

import { DomainException } from './domain.exception.js';

const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export class InvalidEntityId extends DomainException<'INVALID_ENTITY_ID'> {
  constructor() {
    super('Entity id must be a UUID', 'INVALID_ENTITY_ID');
  }
}

/** `Brand` не даёт передать `AccountId` туда, где ждут `WorkspaceId`. */
export abstract class EntityId<Brand extends string> {
  declare protected readonly brand: Brand;
  readonly value: string;

  constructor(value: string = randomUUIDv7()) {
    if (!uuidPattern.test(value)) throw new InvalidEntityId();
    this.value = value.toLowerCase();
  }

  public equals(other: this): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }

  public toJSON(): string {
    return this.value;
  }
}
