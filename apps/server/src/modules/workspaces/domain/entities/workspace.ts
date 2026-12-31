import {
  AccountId,
  Aggregate,
  WorkspaceId,
} from '../../../../shared/kernel/index.js';

type CreateProps = Readonly<{
  name: string;
  creatorId: AccountId;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  name: string;
  members: readonly Readonly<{ accountId: string }>[];
}>;

export class Workspace extends Aggregate<WorkspaceId> {
  private constructor(
    id: WorkspaceId,
    readonly name: string,
    readonly memberIds: readonly AccountId[],
  ) {
    super(id);
  }

  public static create(props: CreateProps): Workspace {
    return new Workspace(new WorkspaceId(), props.name, [props.creatorId]);
  }

  public static reconstitute(props: ReconstituteProps): Workspace {
    return new Workspace(
      new WorkspaceId(props.id),
      props.name,
      props.members.map(({ accountId }) => new AccountId(accountId)),
    );
  }
}
