import { BloubBot } from 'bloub-react';
import type React from 'react';

import type { AvatarFace } from './avatar-face';

type Props = {
  shape: string;
  color: string;
  face: AvatarFace;
  className: string;
};

export const StillBloub: React.FC<Props> = (props) => {
  const { shape, color, face, className } = props;

  return (
    <BloubBot
      // A still frame would stop in the middle of a morph.
      key={`${shape}-${face.state}-${face.expression}`}
      shape={shape}
      color={color}
      {...face}
      frozenAt={0}
      className={className}
    />
  );
};
