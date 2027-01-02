import { useSyncExternalStore } from 'react';

/** Whether anybody can be looking at the page right now. */
export const WindowActivity = {
  Focused: 'focused',
  /** Another window has the focus, but the pointer moves over this one. */
  Hovered: 'hovered',
  /** Hidden, left for another window or not touched for a minute. */
  Resting: 'resting',
} as const;
export type WindowActivity =
  (typeof WindowActivity)[keyof typeof WindowActivity];

const REST_AFTER_MS = 60_000;
const INPUT_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel'];

const activityNow = (): WindowActivity => {
  if (document.hidden) return WindowActivity.Resting;
  return document.hasFocus() ? WindowActivity.Focused : WindowActivity.Hovered;
};

let activity: WindowActivity = WindowActivity.Resting;
let inputAt = 0;
let restTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const change = (next: WindowActivity) => {
  if (next === activity) return;
  activity = next;
  for (const listener of listeners) listener();
};

const rest = () => {
  clearTimeout(restTimer);
  restTimer = undefined;
  change(WindowActivity.Resting);
};

const restWhenUntouched = () => {
  const left = REST_AFTER_MS - (performance.now() - inputAt);
  if (left > 0) restTimer = setTimeout(restWhenUntouched, left);
  else rest();
};

const wake = () => {
  inputAt = performance.now();
  restTimer ??= setTimeout(restWhenUntouched, REST_AFTER_MS);
  change(activityNow());
};

const onVisibilityChange = () => {
  if (document.hidden) rest();
  else if (document.hasFocus()) wake();
};

const onPointerOut = ({ relatedTarget }: PointerEvent) => {
  if (!relatedTarget && !document.hasFocus()) rest();
};

const start = () => {
  for (const name of INPUT_EVENTS)
    document.addEventListener(name, wake, { capture: true, passive: true });
  document.addEventListener('pointerout', onPointerOut);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('focus', wake);
  window.addEventListener('blur', rest);
  onVisibilityChange();
};

const stop = () => {
  for (const name of INPUT_EVENTS)
    document.removeEventListener(name, wake, { capture: true });
  document.removeEventListener('pointerout', onPointerOut);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('focus', wake);
  window.removeEventListener('blur', rest);
  rest();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
};

export const useWindowActivity = (): WindowActivity =>
  useSyncExternalStore(subscribe, () => activity);
