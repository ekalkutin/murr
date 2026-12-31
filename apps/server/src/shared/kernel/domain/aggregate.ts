import type { EntityId } from './entity-id.js';

export abstract class Aggregate<Id extends EntityId<string>> {
  protected constructor(readonly id: Id) {}
}
