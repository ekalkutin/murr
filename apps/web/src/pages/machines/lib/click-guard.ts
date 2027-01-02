const HOLD_MS = 1000;

/**
 * Swallows the second half of a double click when it lands on another button
 * that has just taken the place of the first one.
 */
export const createClickGuard = () => {
  let heldAt = -Infinity;

  return {
    hold: () => {
      heldAt = performance.now();
    },
    accepts: () => performance.now() - heldAt >= HOLD_MS,
  };
};
