import { BloubBot, type Block, type StateId } from 'bloub-react';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { AvatarFace } from './avatar-face';
import { eyeOpenness, isSettled } from './settled-eyes';

type Props = {
  shape: string;
  color: string;
  face: AvatarFace;
  isMoving: boolean;
  fps: number;
  followsPointer: boolean;
  className: string;
};

/** A change of the face takes this long. */
const MORPH_S = 0.5;

const holdState = (state: StateId): Block[] => [{ state, duration: Infinity }];

/**
 * `BloubBot` can only run or show a moment, and a jump between them is seen.
 * So it stops at the moment it has come to, when the change of the face is over
 * and the eyes are open, and goes on from there.
 */
export const MovingBloub: React.FC<Props> = (props) => {
  const { shape, color, face, isMoving, className } = props;
  const { fps, followsPointer } = props;
  const { state, expression } = face;
  const rootRef = useRef<HTMLSpanElement>(null);
  const [frozenAt, setFrozenAt] = useState<number | undefined>(0);
  const clock = useRef({ startedAt: 0, elapsed: 0 });
  /** `null` while it has no reason to stop. */
  const stopAfter = useRef<number | null>(null);
  const openness = useRef<number[]>([]);
  const shown = useRef({
    isMoving: false,
    face: `${shape}-${state}-${expression}`,
  });
  const cycle = useMemo(() => holdState(state), [state]);

  const now = () => clock.current.startedAt + clock.current.elapsed;

  useEffect(() => {
    const next = { isMoving, face: `${shape}-${state}-${expression}` };
    const isSame =
      next.isMoving === shown.current.isMoving &&
      next.face === shown.current.face;
    shown.current = next;
    if (isSame) return;
    openness.current = [];
    stopAfter.current = isMoving ? null : now() + MORPH_S;
    setFrozenAt(undefined);
  }, [isMoving, shape, state, expression]);

  /** The only sign of a frame. Starts from zero after every stop. */
  const onFrame = (elapsed: number) => {
    if (elapsed < clock.current.elapsed) clock.current.startedAt = now();
    clock.current.elapsed = elapsed;
    if (stopAfter.current === null || now() < stopAfter.current) return;
    openness.current.push(eyeOpenness(rootRef.current));
    if (!isSettled(openness.current)) return;
    stopAfter.current = null;
    setFrozenAt(now());
  };

  return (
    <span ref={rootRef} className='contents'>
      <BloubBot
        shape={shape}
        color={color}
        state={state}
        expression={expression}
        cycle={cycle}
        playing
        onElapsedChange={onFrame}
        frozenAt={frozenAt}
        fps={fps}
        follow={followsPointer && isMoving}
        className={className}
      />
    </span>
  );
};
