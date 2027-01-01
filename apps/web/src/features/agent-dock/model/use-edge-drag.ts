import type React from 'react';
import { useEffect, useRef, useState } from 'react';

import { prefersReducedMotion } from '../../../shared/lib';
import { clamp } from '../lib/dock-geometry';
import type { DockScene } from '../lib/dock-scene';

type Options = {
  scene: DockScene;
  offset: number;
  /** Distance the dock can travel along the edge. */
  room: number;
  onMove: (offset: number) => void;
  onMoved: (offset: number) => void;
};

/** Stretches the dock by the speed it really moves at. */
const followSpeed = (scene: DockScene) => {
  const position = () =>
    window.screenY +
    (scene.refs.stage.current?.getBoundingClientRect().top ?? 0);
  let lastY = position();
  let lastTime = performance.now();
  let speed = 0;

  const step = (now: number) => {
    const elapsed = now - lastTime;
    if (elapsed > 0) {
      const y = position();
      speed = speed * 0.5 + ((y - lastY) / elapsed) * 0.5;
      lastY = y;
      lastTime = now;
      scene.pull(speed);
    }
    frame = requestAnimationFrame(step);
  };
  let frame = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(frame);
    scene.pull(0);
  };
};

export const useEdgeDrag = (options: Options) => {
  const { scene, offset, room, onMove, onMoved } = options;
  const [dragging, setDragging] = useState(false);
  const endDrag = useRef<() => void>(null);

  useEffect(() => () => endDrag.current?.(), []);

  const start = (event: React.PointerEvent<Element>) => {
    if (event.button !== 0 || endDrag.current) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const startY = event.screenY;
    const listeners = new AbortController();
    const { signal } = listeners;
    const stopSpeed = prefersReducedMotion() ? undefined : followSpeed(scene);
    let next = offset;
    setDragging(true);

    const end = () => {
      endDrag.current = null;
      listeners.abort();
      stopSpeed?.();
      setDragging(false);
      onMoved(next);
    };
    endDrag.current = end;

    const move = (moved: Event) => {
      if (!(moved instanceof PointerEvent) || room <= 0) return;
      next = clamp(offset + (moved.screenY - startY) / room, 0, 1);
      onMove(next);
    };
    handle.addEventListener('pointermove', move, { signal });
    handle.addEventListener('pointerup', end, { signal });
    handle.addEventListener('pointercancel', end, { signal });
    handle.addEventListener('lostpointercapture', end, { signal });
  };

  return { dragging, start };
};
