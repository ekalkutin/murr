import { BotIcon } from 'lucide-react';
import type React from 'react';
import { useCallback, useRef, useState } from 'react';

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

import {
  REDUCED_MOTION,
  useIsOnScreen,
  useMediaQuery,
  useWindowActivity,
  WindowActivity,
} from '../../lib';

import {
  avatarFace,
  avatarFps,
  AvatarMood,
  AvatarMotion,
  isAvatarMoving,
  nextHoverFace,
  type AvatarFace,
} from './avatar-face';
import { MovingBloub } from './moving-bloub';
import { StillBloub } from './still-bloub';
import { useHoverGroup } from './use-hover-group';
import { useWorkingExpression } from './use-working-expression';

type Props = {
  avatar: UpdateAgentDto['avatar'];
  mood?: AvatarMood;
  motion?: AvatarMotion;
  /** Goes through all faces while the agent works. */
  changesFaces?: boolean;
  followsPointer?: boolean;
  className?: string;
};

type GeneratedAvatar = Extract<
  Props['avatar'],
  { kind: typeof AvatarKind.Generated }
>;
type ImageAvatar = Extract<Props['avatar'], { kind: typeof AvatarKind.Image }>;

const FALLBACK_DELAY_MS = 300;
/** The drawing leaves room for effects, so it is larger than the box. */
const DRAWING = 'absolute -inset-[14%] size-[128%] max-w-none';

const imageUrl = (avatar: ImageAvatar) =>
  'imageId' in avatar
    ? `${API_PREFIX}${AgentsApi.AvatarImage.replace(':imageId', avatar.imageId)}`
    : `data:image/webp;base64,${avatar.image}`;

const Picture: React.FC<{ avatar: ImageAvatar }> = ({ avatar }) => (
  <Avatar className='size-full'>
    <AvatarImage src={imageUrl(avatar)} alt='' />
    <AvatarFallback delay={FALLBACK_DELAY_MS}>
      <BotIcon className='size-1/2' />
    </AvatarFallback>
  </Avatar>
);

const StillAvatar: React.FC<Props> = (props) => {
  const { avatar, mood = AvatarMood.Idle, className = '' } = props;

  return (
    <span aria-hidden className={`relative block shrink-0 ${className}`}>
      {avatar.kind === AvatarKind.Image ? (
        <Picture avatar={avatar} />
      ) : (
        <StillBloub
          shape={avatar.shape}
          color={avatar.color}
          face={avatarFace({
            motion: AvatarMotion.Still,
            mood,
            resting: avatar.expression,
            workingExpression: null,
            hoverFace: null,
          })}
          className={DRAWING}
        />
      )}
    </span>
  );
};

const LiveAvatar: React.FC<Props> = (props) => {
  const { avatar, mood = AvatarMood.Idle, className = '' } = props;
  const { motion = AvatarMotion.Still, changesFaces = false } = props;
  const { followsPointer = false } = props;
  const ref = useRef<HTMLSpanElement>(null);
  const isOnScreen = useIsOnScreen(ref);
  const activity = useWindowActivity();
  const isBusy =
    mood === AvatarMood.Working &&
    isOnScreen &&
    activity !== WindowActivity.Resting;

  return (
    <span
      ref={ref}
      aria-hidden
      className={`relative block shrink-0 ${isBusy ? 'animate-agent-breathe' : ''} ${className}`}
    >
      {avatar.kind === AvatarKind.Image ? (
        <Picture avatar={avatar} />
      ) : (
        <LiveDrawing
          rootRef={ref}
          avatar={avatar}
          mood={mood}
          motion={motion}
          activity={activity}
          isOnScreen={isOnScreen}
          isBusy={isBusy}
          changesFaces={changesFaces}
          followsPointer={followsPointer}
        />
      )}
    </span>
  );
};

type DrawingProps = {
  rootRef: React.RefObject<HTMLSpanElement | null>;
  avatar: GeneratedAvatar;
  mood: AvatarMood;
  motion: AvatarMotion;
  activity: WindowActivity;
  isOnScreen: boolean;
  isBusy: boolean;
  changesFaces: boolean;
  followsPointer: boolean;
};

const LiveDrawing: React.FC<DrawingProps> = (props) => {
  const { rootRef, avatar, mood, motion, activity, isOnScreen } = props;
  const { isBusy, changesFaces, followsPointer } = props;
  const { shape, color, expression: resting } = avatar;
  const [isHovered, setIsHovered] = useState(false);
  const [hoverFace, setHoverFace] = useState<AvatarFace | null>(null);
  const workingExpression = useWorkingExpression(changesFaces && isBusy);

  const onHover = useCallback(
    (next: boolean) => {
      setIsHovered(next);
      if (next) setHoverFace((previous) => nextHoverFace(resting, previous));
    },
    [resting],
  );
  useHoverGroup(rootRef, onHover);

  return (
    <MovingBloub
      shape={shape}
      color={color}
      face={avatarFace({
        motion,
        mood,
        resting,
        workingExpression: changesFaces ? workingExpression : null,
        hoverFace: isHovered ? hoverFace : null,
      })}
      isMoving={isAvatarMoving({
        motion,
        mood,
        activity,
        isOnScreen,
        isHovered,
      })}
      fps={avatarFps({ motion, mood, isHovered })}
      followsPointer={followsPointer}
      className={DRAWING}
    />
  );
};

export const AgentAvatar: React.FC<Props> = (props) => {
  const isReduced = useMediaQuery(REDUCED_MOTION);

  return isReduced ||
    (props.motion ?? AvatarMotion.Still) === AvatarMotion.Still ? (
    <StillAvatar {...props} />
  ) : (
    <LiveAvatar {...props} />
  );
};
