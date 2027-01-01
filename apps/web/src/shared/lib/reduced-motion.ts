import { useSyncExternalStore } from 'react';

const query = matchMedia('(prefers-reduced-motion: reduce)');

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export const prefersReducedMotion = () => query.matches;

export const useReducedMotion = () =>
  useSyncExternalStore(subscribe, prefersReducedMotion);
