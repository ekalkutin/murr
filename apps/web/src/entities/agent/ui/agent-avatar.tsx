import { POSES, type ExpressionId } from '@norbert_bodziony/bloub';
import {
  plushExpression,
  type PlushBotProps,
  type PlushState,
} from '@norbert_bodziony/bloub/plush';
import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { useReducedMotion } from '../../../shared/lib';
import { useAmbientMotion } from '../lib/ambient-motion';
import { mountPlushBot } from '../lib/plush-bot';
import { useOnScreen } from '../lib/use-on-screen';
import { useHoverFace, useWorkingFace } from '../lib/use-plush-face';
import { AgentMood, type Agent } from '../model/agent';

import styles from './agent-avatar.module.css';

const FPS = 60;
const BACKGROUND_FPS = 30;
const DRAWING_SIZE = 100;
/** The plush sits low in its box, this share of the size lifts it. */
const OPTICAL_LIFT = 0.14;
const PHASE_SPREAD_SECONDS = 1.4;
const bodyStyle = { transform: 'scale(1.15)' };

type Face = {
  state: PlushState;
  expression: ExpressionId | null;
  busy: boolean;
};

const MOOD_FACES: Record<AgentMood, Face> = {
  [AgentMood.Idle]: { state: 'idle', expression: null, busy: false },
  [AgentMood.Working]: {
    state: 'thinking',
    expression: 'attentif',
    busy: true,
  },
  [AgentMood.Waiting]: { state: 'notify', expression: 'curieux', busy: false },
  [AgentMood.Responded]: { state: 'idle', expression: 'heureux', busy: false },
};

const frozenPose = (state: PlushState) =>
  POSES[
    state === 'wink' || state === 'wide' || state === 'notify' ? state : 'idle'
  ];

/** Keeps the avatars of one list from moving in step. */
const animationPhase = (id: string) => {
  let hash = 0x811c9dc5;
  for (const character of id) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return ((hash >>> 0) / 0x100000000) * PHASE_SPREAD_SECONDS;
};

type PlushProps = { bot: PlushBotProps; dots: boolean };

const Plush: React.FC<PlushProps> = (props) => {
  const { bot, dots } = props;
  const host = useRef<HTMLSpanElement>(null);
  const mounted = useRef<ReturnType<typeof mountPlushBot>>(null);
  const initialBot = useRef(bot);
  const [dotsHost, setDotsHost] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!host.current) return;
    const plush = mountPlushBot(host.current, initialBot.current);
    mounted.current = plush;
    return () => {
      mounted.current = null;
      plush.unmount();
    };
  }, []);

  useLayoutEffect(() => {
    mounted.current?.update({ ...bot, dotsHost: dotsHost ?? undefined });
  });

  return (
    <>
      <span ref={host} className='contents' />
      {dots && (
        <span ref={setDotsHost} className={styles.dots} style={bodyStyle} />
      )}
    </>
  );
};

type Props = {
  agent: Pick<Agent, 'id' | 'look'>;
  mood?: AgentMood;
  /** Changes faces while working instead of showing the thinking dots. */
  workingFaces?: boolean;
  /** Side of the box in pixels. */
  size: number;
  className?: string;
};

export const AgentAvatar: React.FC<Props> = (props) => {
  const { agent, mood = AgentMood.Idle, workingFaces = false } = props;
  const { size, className = '' } = props;
  const { shape, color, expression: resting } = agent.look;

  const element = useRef<HTMLSpanElement>(null);
  const onScreen = useOnScreen(element);
  const ambientMotion = useAmbientMotion();
  const reducedMotion = useReducedMotion();
  const { interacting, face: hoverFace } = useHoverFace(element, resting);

  const visible = ambientMotion && onScreen;
  const cyclesFaces = workingFaces && mood === AgentMood.Working;
  const workingFace = useWorkingFace(cyclesFaces && visible && !reducedMotion);

  const face: Face = cyclesFaces
    ? {
        state: 'idle',
        expression: reducedMotion ? 'attentif' : workingFace,
        busy: true,
      }
    : MOOD_FACES[mood];
  const hover =
    interacting && !reducedMotion && mood === AgentMood.Idle ? hoverFace : null;
  const state = hover?.state ?? face.state;
  const expression = face.expression ?? hover?.expression ?? resting;

  const [hasThought, setHasThought] = useState(false);
  if (state === 'thinking' && !hasThought) setHasThought(true);

  const moving = !reducedMotion && (interacting || (face.busy && visible));
  const bot: PlushBotProps = {
    size: DRAWING_SIZE,
    shape,
    color,
    state,
    expression: plushExpression(expression, size),
    transition: 'pop',
    eyeScale: 1,
    ariaLabel: '',
    style: bodyStyle,
    ...(reducedMotion
      ? { frozenAt: frozenPose(state) }
      : {
          paused: !moving,
          fps: interacting ? FPS : BACKGROUND_FPS,
          autoPause: true,
          initialPhase: animationPhase(agent.id),
        }),
  };

  return (
    <span
      ref={element}
      aria-hidden
      className={`${styles.avatar} ${className}`}
      style={
        {
          width: size,
          height: size,
          '--avatar-offset': `${-size * OPTICAL_LIFT}px`,
        } as React.CSSProperties
      }
    >
      <Plush
        key={reducedMotion ? `${state} ${expression}` : 'moving'}
        bot={bot}
        dots={hasThought && !reducedMotion}
      />
    </span>
  );
};
