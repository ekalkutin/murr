import { EXPRESSIONS, type ExpressionId } from '@norbert_bodziony/bloub';
import type { PlushState } from '@norbert_bodziony/bloub/plush';
import { useEffect, useState, type RefObject } from 'react';

type HoverFace = { state: PlushState; expression: ExpressionId | null };

const HOVER_WINK: HoverFace = { state: 'wink', expression: null };
const HOVER_FACES: HoverFace[] = [
  HOVER_WINK,
  { state: 'idle', expression: 'surpris' },
  { state: 'idle', expression: 'excite' },
  { state: 'idle', expression: 'attentif' },
  { state: 'idle', expression: 'curieux' },
];
const HOVER_GROUP = "button, a, [role='button'], [role='menuitem']";

const WORKING_FACE_MIN_MS = 700;
const WORKING_FACE_MAX_MS = 3200;

const pick = <T>(choices: T[], fallback: T) =>
  choices[Math.floor(Math.random() * choices.length)] ?? fallback;

const nextHoverFace = (previous: HoverFace | null, resting: ExpressionId) =>
  pick(
    HOVER_FACES.filter(
      (face) => face !== previous && face.expression !== resting,
    ),
    HOVER_WINK,
  );

const nextWorkingFace = (current: ExpressionId | null): ExpressionId =>
  pick(
    EXPRESSIONS.map(({ id }) => id).filter((id) => id !== current),
    'attentif',
  );

/** A new face each time the pointer enters the button around the avatar. */
export const useHoverFace = (
  avatar: RefObject<HTMLElement | null>,
  resting: ExpressionId,
) => {
  const [interacting, setInteracting] = useState(false);
  const [face, setFace] = useState<HoverFace | null>(null);

  useEffect(() => {
    const target =
      avatar.current?.closest<HTMLElement>(HOVER_GROUP) ?? avatar.current;
    if (!target) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    const start = () => {
      setFace((previous) => nextHoverFace(previous, resting));
      setInteracting(true);
    };
    const stop = () => setInteracting(false);

    target.addEventListener('pointerenter', start, { signal });
    target.addEventListener('pointerleave', stop, { signal });
    target.addEventListener(
      'focusin',
      ({ target: focused }) => {
        if (focused instanceof Element && focused.matches(':focus-visible'))
          start();
      },
      { signal },
    );
    target.addEventListener('focusout', stop, { signal });
    return () => listeners.abort();
  }, [avatar, resting]);

  return { interacting, face };
};

/** Changes the face at random intervals while the agent works. */
export const useWorkingFace = (active: boolean) => {
  const [face, setFace] = useState(() => nextWorkingFace(null));

  useEffect(() => {
    if (!active) return;
    let timer = 0;
    const schedule = () => {
      const spread = WORKING_FACE_MAX_MS - WORKING_FACE_MIN_MS;
      timer = window.setTimeout(
        () => {
          setFace(nextWorkingFace);
          schedule();
        },
        WORKING_FACE_MIN_MS + Math.random() * spread,
      );
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [active]);

  return face;
};
