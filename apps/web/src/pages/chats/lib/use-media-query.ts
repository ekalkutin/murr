import { useCallback, useSyncExternalStore } from 'react';

export const useMediaQuery = (query: string): boolean =>
  useSyncExternalStore(
    useCallback(
      (onChange) => {
        const media = window.matchMedia(query);
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
      },
      [query],
    ),
    () => window.matchMedia(query).matches,
  );

/** The list and a chat fit side by side. The same width as `md` in Tailwind. */
export const WIDE_SCREEN = '(width >= 48rem)';
/** An open thread fits between the list of agents and the edge. */
export const PANEL_BESIDE_LIST = '(width >= 64rem)';
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
export const TOUCH_SCREEN = '(pointer: coarse)';
