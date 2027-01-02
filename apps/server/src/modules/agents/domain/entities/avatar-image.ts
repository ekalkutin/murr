import { AvatarImageInvalid } from '../exceptions/index.js';
import { AvatarImageId } from '../value-objects/index.js';

type ReconstituteProps = Readonly<{
  id: string;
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

/** Часть агента: сохраняется и удаляется вместе с ним. */
export class AvatarImage {
  private constructor(
    readonly id: AvatarImageId,
    readonly bytes: Uint8Array,
    readonly mimeType: string,
  ) {}

  public static create(bytes: Uint8Array): AvatarImage {
    return new AvatarImage(new AvatarImageId(), bytes, mimeTypeOf(bytes));
  }

  public static reconstitute(props: ReconstituteProps): AvatarImage {
    return new AvatarImage(
      new AvatarImageId(props.id),
      props.bytes,
      mimeTypeOf(props.bytes),
    );
  }
}
