import { BloubBot, makeBlock } from 'bloub-react';
import { BotIcon } from 'lucide-react';
import type React from 'react';

import { API_PREFIX } from '@murr/contracts/server/address';
import {
  AgentsApi,
  AvatarKind,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@murr/ui/primitives/avatar';

type Props = {
  avatar: UpdateAgentDto['avatar'];
  /** Blinks and looks at the pointer. */
  isAlive?: boolean;
  className?: string;
};

const FALLBACK_DELAY_MS = 300;
const IDLE_CYCLE = [makeBlock('idle')];

const imageUrl = (
  avatar: Extract<Props['avatar'], { kind: typeof AvatarKind.Image }>,
) =>
  'imageId' in avatar
    ? `${API_PREFIX}${AgentsApi.AvatarImage.replace(':imageId', avatar.imageId)}`
    : `data:image/webp;base64,${avatar.image}`;

export const AgentAvatar: React.FC<Props> = (props) => {
  const { avatar, isAlive = false, className = '' } = props;

  if (avatar.kind === AvatarKind.Image)
    return (
      <Avatar className={className}>
        <AvatarImage src={imageUrl(avatar)} alt='' />
        <AvatarFallback delay={FALLBACK_DELAY_MS}>
          <BotIcon className='size-1/2' />
        </AvatarFallback>
      </Avatar>
    );

  const { shape, expression, color } = avatar;
  const isStill =
    !isAlive || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <span aria-hidden className={`relative block shrink-0 ${className}`}>
      {/* The drawing leaves room for effects, so it is larger than the box. */}
      <BloubBot
        // A still frame would stop in the middle of a morph.
        key={isStill ? `${shape}-${expression}` : 'alive'}
        shape={shape}
        expression={expression}
        color={color}
        cycle={IDLE_CYCLE}
        frozenAt={isStill ? 0 : undefined}
        follow={!isStill}
        className='absolute -inset-[14%] size-[128%] max-w-none'
      />
    </span>
  );
};
