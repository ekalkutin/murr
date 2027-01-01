import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { useReducedMotion } from '../../../shared/lib';
import { DockIcon } from '../../../shared/ui/dock-icons';
import {
  BadgeKind,
  BadgePhase,
  nextBadgeView,
  sameBadge,
  stillBadge,
  unreadCount,
  type Badge,
} from '../lib/badge-view';
import { useOnScreen } from '../lib/use-on-screen';

import styles from './agent-badge.module.css';

const RESIZE: KeyframeAnimationOptions = {
  duration: 280,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
};

/** Stretches the pill from its old width when the number gets longer. */
const useSmoothWidth = (count: number | null, reducedMotion: boolean) => {
  const element = useRef<HTMLSpanElement>(null);
  const width = useRef<string>(null);
  const resize = useRef<Animation>(null);

  useLayoutEffect(() => {
    const badge = element.current;
    if (!badge || count === null) {
      width.current = null;
      return;
    }
    const running = resize.current?.playState === 'running';
    const from = running ? getComputedStyle(badge).width : width.current;
    resize.current?.cancel();
    const to = getComputedStyle(badge).width;
    width.current = to;
    if (from && from !== to && !reducedMotion)
      resize.current = badge.animate([{ width: from }, { width: to }], RESIZE);
  }, [count, reducedMotion]);

  return element;
};

type Props = { badge: Badge | null };

export const AgentBadge: React.FC<Props> = (props) => {
  const { badge } = props;
  const reducedMotion = useReducedMotion();
  const [view, setView] = useState(() => stillBadge(badge));
  if (!sameBadge(badge, view.source))
    setView(reducedMotion ? stillBadge(badge) : nextBadgeView(view, badge));

  const { shown, phase, oldCount } = view;
  const count = unreadCount(shown);
  const element = useSmoothWidth(count, reducedMotion);

  if (!shown) return null;
  return (
    <BadgePill
      ref={element}
      kind={shown.kind}
      phase={phase}
      onSettled={() => setView(stillBadge(badge))}
    >
      {shown.kind === BadgeKind.Working && (
        <span className={styles.balls}>
          <i />
          <i />
          <i />
        </span>
      )}
      {shown.kind === BadgeKind.Waiting && (
        <DockIcon name='message-circle-question-mark' className='size-3' />
      )}
      {oldCount !== null && (
        <span key={`old-${oldCount}`} data-old className={styles.count}>
          {oldCount}
        </span>
      )}
      {count !== null && (
        <span key={count} className={styles.count}>
          {count}
        </span>
      )}
    </BadgePill>
  );
};

type PillProps = {
  ref: React.RefObject<HTMLSpanElement | null>;
  kind: Badge['kind'];
  phase: (typeof BadgePhase)[keyof typeof BadgePhase];
  onSettled: () => void;
  children: React.ReactNode;
};

const BadgePill: React.FC<PillProps> = (props) => {
  const { ref, kind, phase, onSettled, children } = props;
  const onScreen = useOnScreen(ref);

  return (
    <span
      ref={ref}
      aria-hidden
      data-kind={kind}
      data-phase={phase}
      data-still={onScreen ? undefined : ''}
      className={styles.badge}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onSettled();
      }}
    >
      {children}
    </span>
  );
};
