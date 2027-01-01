import type React from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';

import { DockEdge } from '@murr/platform';

import { useMessages } from '../../../shared/i18n';
import { clamp } from '../lib/dock-geometry';
import type { DockScene } from '../lib/dock-scene';

import styles from './edge-strip.module.css';

const FEEL_DISTANCE = 160;
const REVEAL_DISTANCE = 28;
const WAVE_REST_MS = 12_000;
const LATER_WAVE_REST_MS = 30_000;
const WAVES_BEFORE_LATER_REST = 3;

/** The wave comes back less and less often while nobody answers. */
const useWave = (active: boolean) => {
  const strip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = strip.current;
    if (!active || !element) return;
    let waves = 0;
    let rest = 0;
    const start = () => element.setAttribute('data-wave', '');
    const end = ({ pseudoElement }: AnimationEvent) => {
      if (pseudoElement !== '::after') return;
      element.removeAttribute('data-wave');
      waves += 1;
      const wait =
        waves < WAVES_BEFORE_LATER_REST ? WAVE_REST_MS : LATER_WAVE_REST_MS;
      rest = window.setTimeout(start, wait);
    };
    element.addEventListener('animationend', end);
    start();
    return () => {
      window.clearTimeout(rest);
      element.removeEventListener('animationend', end);
      element.removeAttribute('data-wave');
    };
  }, [active]);

  return strip;
};

type Props = {
  scene: DockScene;
  edge: DockEdge;
  /** Center of the dock in the area. */
  top: number;
  shown: boolean;
  /** Some agent waits for an answer. */
  asks: boolean;
  onNearChange: (near: boolean) => void;
  onShow: () => void;
};

/** Stays at the edge in place of the hidden dock and grows to the pointer. */
export const EdgeStrip: React.FC<Props> = (props) => {
  const { scene, edge, top, shown, asks, onNearChange, onShow } = props;
  const t = useMessages('agentDock');
  const strip = useWave(shown && asks);

  const follow = useEffectEvent((pointer: PointerEvent | null) => {
    const element = strip.current;
    const body = scene.refs.hitArea.current?.getBoundingClientRect();
    const area = element?.offsetParent?.getBoundingClientRect();
    if (!element || !body || !area) return;
    element.style.setProperty('--strip-height', `${Math.round(body.height)}px`);

    const distance = pointer
      ? Math.hypot(
          edge === DockEdge.Left
            ? pointer.clientX - area.left
            : area.right - pointer.clientX,
          Math.max(
            0,
            body.top - pointer.clientY,
            pointer.clientY - body.bottom,
          ),
        )
      : Infinity;
    onNearChange(distance <= REVEAL_DISTANCE);
    const near = (FEEL_DISTANCE - distance) / (FEEL_DISTANCE - REVEAL_DISTANCE);
    element.style.setProperty(
      '--near',
      shown ? clamp(near, 0, 1).toFixed(2) : '0',
    );
  });
  const leave = useEffectEvent(() => onNearChange(false));

  useEffect(() => {
    let frame = 0;
    const schedule = (pointer: PointerEvent | null) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => follow(pointer));
    };
    const move = (event: PointerEvent) => schedule(event);
    const out = () => schedule(null);
    schedule(null);
    document.addEventListener('pointermove', move);
    document.documentElement.addEventListener('pointerleave', out);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', out);
      leave();
    };
  }, []);

  return (
    <button
      ref={strip}
      type='button'
      aria-label={t(asks ? 'showAsks' : 'show')}
      aria-hidden={!shown}
      tabIndex={shown ? 0 : -1}
      data-edge={edge}
      data-shown={shown ? '' : undefined}
      data-asks={asks ? '' : undefined}
      className={styles.strip}
      style={{ top }}
      onClick={onShow}
    />
  );
};
