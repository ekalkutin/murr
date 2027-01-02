import { Aggregate } from '../../../../shared/kernel/index.js';
import { AvatarImageInvalid } from '../exceptions/index.js';
import { AgentId, AvatarImageId } from '../value-objects/index.js';

type CreateProps = Readonly<{
  agentId: AgentId;
  bytes: Uint8Array;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  agentId: string;
  bytes: Uint8Array;
}>;

const PNG_SIGNATURE = '89504e470d0a1a0a';

/** Формат узнаём по содержимому: SVG со скриптом сюда попасть не должен. */
const mimeTypeOf = (bytes: Uint8Array): string => {
  const header = Buffer.from(bytes.subarray(0, 12));
  if (header.toString('hex', 0, 8) === PNG_SIGNATURE) return 'image/png';
  if (
    header.toString('latin1', 0, 4) === 'RIFF' &&
    header.toString('latin1', 8, 12) === 'WEBP'
  )
    return 'image/webp';

  throw new AvatarImageInvalid();
};

export class AvatarImage extends Aggregate<AvatarImageId> {
  private constructor(
    id: AvatarImageId,
    readonly agentId: AgentId,
    readonly bytes: Uint8Array,
    readonly mimeType: string,
  ) {
    super(id);
  }

  public static create({ agentId, bytes }: CreateProps): AvatarImage {
    return new AvatarImage(
      new AvatarImageId(),
      agentId,
      bytes,
      mimeTypeOf(bytes),
    );
  }

  public static reconstitute(props: ReconstituteProps): AvatarImage {
    return new AvatarImage(
      new AvatarImageId(props.id),
      new AgentId(props.agentId),
      props.bytes,
      mimeTypeOf(props.bytes),
    );
  }
}
