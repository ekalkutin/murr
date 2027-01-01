import type React from 'react';

import { clamp, SEAT_PITCH, seatCenterY } from './dock-geometry';
import { SEAT_FADE, type DockScene } from './dock-scene';
import { createScrollStep } from './drag-scroll';

const START_DISTANCE = 4;
const SCROLL_SPEED = 0.25;

type Callbacks = {
  onStart: () => void;
  /** The order is null when the drag did not change anything. */
  onEnd: (order: string[] | null) => void;
};

/** Follows one press on a seat. Returns a function that cancels it. */
export const startSeatDrag = (
  scene: DockScene,
  id: string,
  event: React.PointerEvent<HTMLElement>,
  { onStart, onEnd }: Callbacks,
) => {
  const stage = scene.refs.stage.current!;
  const list = scene.refs.seatScroll.current!;
  const element = event.currentTarget;
  const { pointerId } = event;
  const listeners = new AbortController();
  const initial = [...scene.seatOrder];

  const stageY = (clientY: number) => {
    const { top, height } = stage.getBoundingClientRect();
    return ((clientY - top) * stage.offsetHeight) / height;
  };

  const startY = stageY(event.clientY);
  let pointerY = startY;
  let order = initial;
  let started = false;
  let startScroll = 0;
  let startSeatY = 0;
  let frame = 0;

  const follow = () => {
    const first = seatCenterY(0, order.length);
    const last = seatCenterY(order.length - 1, order.length);
    const moved = pointerY - startY + list.scrollTop - startScroll;
    const y = clamp(startSeatY + moved, first, last);
    const index = Math.round((y - first) / SEAT_PITCH);
    if (order[index] !== id) {
      order = order.filter((seat) => seat !== id);
      order.splice(index, 0, id);
      scene.previewOrder(order);
    }
    scene.holdSeat(id, y);
  };

  const scrollStep = createScrollStep();
  const scroll = (time: number) => {
    const above = list.offsetTop + SEAT_FADE - pointerY;
    const below = pointerY - (list.offsetTop + list.offsetHeight - SEAT_FADE);
    const speed = above > 0 ? -above : Math.max(0, below);
    const before = list.scrollTop;
    list.scrollTop += scrollStep(speed * SCROLL_SPEED, time);
    if (list.scrollTop !== before) follow();
    frame = requestAnimationFrame(scroll);
  };

  const start = () => {
    started = true;
    onStart();
    startScroll = list.scrollTop;
    startSeatY = scene.seatY(id);
    element.setPointerCapture(pointerId);
    frame = requestAnimationFrame(scroll);
  };

  const finish = (keep: boolean) => {
    listeners.abort();
    cancelAnimationFrame(frame);
    if (!started) return;
    started = false;
    if (element.hasPointerCapture(pointerId))
      element.releasePointerCapture(pointerId);
    const changed = order.some((seat, index) => seat !== initial[index]);
    const sameSeats =
      order.length === scene.seatOrder.length &&
      order.every((seat) => scene.seatOrder.includes(seat));
    if (keep && changed && sameSeats) {
      scene.commitOrder(order);
      onEnd(order);
    } else {
      scene.commitOrder(scene.seatOrder);
      onEnd(null);
    }
  };

  const { signal } = listeners;
  const samePointer = (other: PointerEvent) => other.pointerId === pointerId;
  window.addEventListener(
    'pointermove',
    (moved) => {
      if (!samePointer(moved)) return;
      pointerY = stageY(moved.clientY);
      if (!started && Math.abs(pointerY - startY) < START_DISTANCE) return;
      if (!started) start();
      follow();
    },
    { signal },
  );
  window.addEventListener(
    'pointerup',
    (released) => samePointer(released) && finish(true),
    { signal },
  );
  window.addEventListener(
    'pointercancel',
    (cancelled) => samePointer(cancelled) && finish(false),
    { signal },
  );
  window.addEventListener(
    'keydown',
    (pressed) => {
      if (pressed.key !== 'Escape' || !started) return;
      pressed.preventDefault();
      pressed.stopPropagation();
      finish(false);
    },
    { signal, capture: true },
  );

  return () => finish(false);
};
