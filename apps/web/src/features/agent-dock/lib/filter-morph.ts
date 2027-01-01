import { flushSync } from 'react-dom';

import { prefersReducedMotion } from '../../../shared/lib';

const TIMING = { duration: 200, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' };

/** Moves the rows of a list to their new places after a search changes it. */
export const morphList = (
  list: HTMLElement | null,
  running: Animation[],
  change: () => void,
): Animation[] => {
  if (!list || prefersReducedMotion()) {
    change();
    list?.scrollTo({ top: 0 });
    return [];
  }
  const measure = () => {
    const { top, height } = list.getBoundingClientRect();
    const rows = [...list.querySelectorAll('[role=menuitem]')];
    const tops = new Map(
      rows.map((row) => [row, row.getBoundingClientRect().top - top]),
    );
    return { height, tops };
  };

  const before = measure();
  for (const animation of running) animation.cancel();
  flushSync(change);
  list.scrollTop = 0;
  const after = measure();

  const animations = [...after.tops].map(([row, top]) => {
    const from = before.tops.get(row);
    return row.animate(
      from === undefined
        ? [
            { opacity: 0, filter: 'blur(2px)', transform: 'translateY(4px)' },
            { opacity: 1, filter: 'blur(0)', transform: 'none' },
          ]
        : [{ transform: `translateY(${from - top}px)` }, { transform: 'none' }],
      TIMING,
    );
  });
  const heights = [before.height, after.height];
  const keyframes = heights.map((height) => ({ height: `${height}px` }));
  return [...animations, list.animate(keyframes, TIMING)];
};
