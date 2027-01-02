import { useEffect, useState, type RefObject } from 'react';

const listeners = new WeakMap<Element, (isOnScreen: boolean) => void>();
let observer: IntersectionObserver | undefined;

const observe = (
  element: Element,
  onChange: (isOnScreen: boolean) => void,
): (() => void) => {
  // One for all: a list has an element in every row.
  observer ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries)
      listeners.get(target)?.(isIntersecting);
  });
  listeners.set(element, onChange);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    listeners.delete(element);
  };
};

/** `false` until the browser has looked. */
export const useIsOnScreen = (ref: RefObject<Element | null>): boolean => {
  const [isOnScreen, setIsOnScreen] = useState(false);

  useEffect(
    () => (ref.current ? observe(ref.current, setIsOnScreen) : undefined),
    [ref],
  );

  return isOnScreen;
};
